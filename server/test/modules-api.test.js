import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { seedDemo } from '../seed.js';
import { addPeriod } from '../services/schedule.js';
import { todayStr } from '../services/forecast.js';
import { reservePlan, healthScore, healthBand, indicators, tips } from '../../client/src/lib/modules.js';

/* Checks that the endpoints the two blue pages read still return what the pages expect. */
const tmpUrl = () => 'file:' + path.join(os.tmpdir(), `vlt-mod-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`).replace(/\\/g, '/');

async function harness(fn, { seed = false } = {}) {
  const db = await openDb(tmpUrl());
  if (seed) await seedDemo(db);
  const server = createApp(db).listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) }, body: body && JSON.stringify(body) });
    const type = r.headers.get('content-type') || '';
    return { status: r.status, headers: r.headers, body: r.status === 204 ? null : type.includes('json') ? await r.json() : await r.text() };
  };
  try { await fn({ call }); } finally { server.close(); db.close(); }
}
const loginDemo = async (call) => (await call('POST', '/auth/login', { email: 'demo@vendor.com', password: 'demo123' })).body.token;
const register = async (call) => (await call('POST', '/auth/register', { name: 'Asha', phone: '070', email: 'asha@x.com', password: 'secret1' })).body.token;

test('seasonal page: forecast has everything the reserve calculator reads', () => harness(async ({ call }) => {
  const t = await loginDemo(call);
  const r = await call('GET', '/planner/forecast', null, t);
  assert.equal(r.status, 200);
  assert.equal(typeof r.body.avg_daily_net, 'number');
  assert.equal(r.body.projection.length, 30);
  for (const p of r.body.projection) { assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/); assert.equal(typeof p.net, 'number'); }
  assert.ok(r.body.items.length > 0, 'demo vendor has unpaid installments');
  for (const i of r.body.items) {
    for (const k of ['installment_id', 'lender', 'due_date', 'remaining', 'cumulative_due', 'overdue']) assert.ok(k in i, `item.${k}`);
    assert.ok(i.cumulative_due >= i.remaining - 0.01);
  }
  const plan = reservePlan(r.body.items, todayStr());
  assert.ok(Number.isFinite(plan.recommended) && plan.recommended >= 0);
  assert.equal(plan.recommended % 10, 0);
}, { seed: true }));

test('seasonal page: a vendor with no data gets safe empty values', () => harness(async ({ call }) => {
  const t = await register(call);
  const f = (await call('GET', '/planner/forecast', null, t)).body;
  assert.deepEqual(f.items, []);
  assert.equal(f.has_data, false);
  assert.equal(reservePlan(f.items, todayStr()).recommended, 0);
  assert.deepEqual(reservePlan(f.items, todayStr()).payNow, []);
}));

test('seasonal page: an overdue installment drives a positive reserve', () => harness(async ({ call }) => {
  const t = await register(call);
  const today = todayStr();
  for (let i = 0; i < 6; i++) await call('POST', '/cash', { type: 'income', amount: 500, date: addPeriod(today, 'daily', -i) }, t);
  const loan = await call('POST', '/loans', { lender: 'Late Lender', principal: 3000, term_count: 4, start_date: addPeriod(today, 'weekly', -3) }, t);
  assert.equal(loan.status, 201);
  const f = (await call('GET', '/planner/forecast', null, t)).body;
  assert.ok(f.items.some((i) => i.overdue), 'an installment is overdue');
  const plan = reservePlan(f.items, today);
  assert.ok(plan.payNow.length >= 1 && plan.payNowTotal > 0, 'overdue amounts are listed as pay now');
  assert.ok(plan.recommended > 0, 'later installments still need a reserve');
  assert.ok(plan.due.every((i) => i.days >= 1));
}));

test('health page: risk and dashboard have every field the page reads', () => harness(async ({ call }) => {
  const t = await loginDemo(call);
  const risk = (await call('GET', '/planner/risk', null, t)).body;
  assert.equal(typeof risk.overall_score, 'number');
  assert.equal(typeof risk.has_data, 'boolean');
  for (const k of ['volatility', 'late_rate', 'avg_daily_net']) assert.equal(typeof risk.factors[k], 'number', `factors.${k}`);
  assert.equal(typeof risk.advice, 'string'); assert.ok(risk.advice.length > 0);
  assert.ok(['claude', 'rules'].includes(risk.advice_source));

  const dash = (await call('GET', '/dashboard', null, t)).body;
  for (const k of ['income_30d', 'expense_30d', 'overdue_installments', 'logging_streak', 'paid_this_month']) assert.equal(typeof dash[k], 'number', k);

  const score = healthScore(risk.overall_score);
  assert.ok(score >= 0 && score <= 100);
  assert.ok(['healthy', 'attention', 'risk'].includes(healthBand(score).key));
  const ind = indicators(risk, dash);
  assert.ok(ind.onTime >= 0 && ind.onTime <= 100);
  assert.ok(tips(ind, risk.has_data).length >= 1);
}, { seed: true }));

test('health page: loan list and loan detail carry what the statement needs', () => harness(async ({ call }) => {
  const t = await loginDemo(call);
  const loans = (await call('GET', '/loans', null, t)).body;
  assert.ok(Array.isArray(loans) && loans.length >= 1);
  for (const l of loans) for (const k of ['id', 'lender', 'principal', 'status']) assert.ok(k in l, `loan.${k}`);
  const full = (await call('GET', `/loans/${loans[0].id}`, null, t)).body;
  for (const k of ['installments', 'payments', 'total_repayable', 'total_paid', 'outstanding', 'start_date', 'end_date', 'term_count', 'frequency', 'interest_type']) assert.ok(k in full, `detail.${k}`);
  assert.ok(Array.isArray(full.installments) && full.installments.length > 0);
}, { seed: true }));

test('health page: statement downloads work and need a login', () => harness(async ({ call }) => {
  const t = await loginDemo(call);
  for (const [url, header] of [['/export/loans.csv', 'lender,seq,due_date,amount_due,amount_paid,status'], ['/export/cash.csv', 'date,type,category,amount,note']]) {
    const r = await call('GET', url, null, t);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^text\/csv/);
    assert.match(r.headers.get('content-disposition'), /attachment/);
    assert.equal(r.body.split('\r\n')[0], header);
    assert.ok(r.body.trim().split('\r\n').length > 1, `${url} has data rows`);
    assert.equal((await call('GET', url)).status, 401);
  }
}, { seed: true }));

test('a vendor only sees their own data on the module endpoints', () => harness(async ({ call }) => {
  const demo = await loginDemo(call);
  const other = await register(call);
  const mine = (await call('GET', '/loans', null, demo)).body;
  assert.ok(mine.length > 0);
  assert.deepEqual((await call('GET', '/loans', null, other)).body, []);
  assert.ok([403, 404].includes((await call('GET', `/loans/${mine[0].id}`, null, other)).status));
  assert.deepEqual((await call('GET', '/planner/forecast', null, other)).body.items, []);
}, { seed: true }));

test('module endpoints reject requests without a token', () => harness(async ({ call }) => {
  for (const url of ['/planner/forecast', '/planner/risk', '/dashboard', '/loans']) assert.equal((await call('GET', url)).status, 401, url);
}));
