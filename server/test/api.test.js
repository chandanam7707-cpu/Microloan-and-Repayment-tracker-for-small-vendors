import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { generateSchedule, addPeriod, installmentAmount } from '../services/schedule.js';
import { todayStr } from '../services/forecast.js';
import { ruleBasedAdvice } from '../services/risk.js';

test('flat schedule sums to principal plus interest', () => {
  const rows = generateSchedule({ principal: 1000, interest_rate: 10, interest_type: 'flat', term_count: 4, frequency: 'weekly', start_date: '2026-01-01' });
  assert.equal(rows.length, 4);
  assert.equal(rows.reduce((s, r) => s + r.amount_due, 0).toFixed(2), '1100.00');
  assert.equal(rows[0].due_date, '2026-01-08');
});

test('reducing PMT matches known value', () => {
  // 12000 at 12% annual, 12 months => 1066.19
  const a = installmentAmount({ principal: 12000, interest_rate: 12, interest_type: 'reducing', term_count: 12, frequency: 'monthly' });
  assert.equal(a.toFixed(2), '1066.19');
});

test('monthly dates clamp to end of month', () => {
  assert.equal(addPeriod('2026-01-31', 'monthly', 1), '2026-02-28');
});

test('end-to-end API flow', async () => {
  const file = path.join(os.tmpdir(), `vlt-test-${process.pid}-${Date.now()}.db`);
  const app = createApp(openDb('file:' + file.replace(/\\/g, '/')));
  const server = app.listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    assert.equal((await call('GET', '/loans')).status, 401);
    const reg = await call('POST', '/auth/register', { name: 'A', email: 'a@x.com', password: 'secret1' });
    assert.equal(reg.status, 201);
    const t = reg.body.token;
    assert.equal((await call('POST', '/auth/login', { email: 'a@x.com', password: 'bad' })).status, 401);

    const today = todayStr();
    for (let i = 1; i <= 14; i++) {
      const date = addPeriod(today, 'daily', -i);
      await call('POST', '/cash', { type: 'income', amount: 1000, date }, t);
      await call('POST', '/cash', { type: 'expense', amount: 300, date }, t);
    }
    assert.equal((await call('POST', '/cash', { type: 'income', amount: -5 }, t)).status, 400);

    const loan = await call('POST', '/loans', { lender: 'MFI', principal: 1000, interest_rate: 10, interest_type: 'flat', term_count: 4, frequency: 'weekly', start_date: today }, t);
    assert.equal(loan.status, 201);
    assert.equal(loan.body.total_repayable, 1100);
    const id = loan.body.id;

    const pay = await call('POST', `/loans/${id}/payments`, { amount: 400 }, t);
    assert.equal(pay.status, 201);
    assert.equal(pay.body.loan.outstanding, 700);
    assert.equal((await call('POST', `/loans/${id}/payments`, { amount: 99999 }, t)).status, 400);

    const detail = await call('GET', `/loans/${id}`, null, t);
    assert.equal(detail.body.installments[0].status, 'paid');
    assert.equal(detail.body.installments[1].status, 'partial');

    const f = await call('GET', '/planner/forecast', null, t);
    assert.ok(f.body.avg_daily_net > 600);
    const s = await call('POST', '/planner/suggest', { principal: 2000, interest_rate: 10 }, t);
    assert.equal(s.body.options.length, 3);
    const r = await call('GET', '/planner/risk', null, t);
    assert.ok(['low', 'medium', 'high'].includes(r.body.overall_level));
    assert.ok(r.body.advice.length > 0);

    // second user cannot see first user's loan
    const reg2 = await call('POST', '/auth/register', { name: 'B', email: 'b@x.com', password: 'secret2' });
    assert.equal((await call('GET', `/loans/${id}`, null, reg2.body.token)).status, 404);

    // paying everything closes the loan
    await call('POST', `/loans/${id}/payments`, { amount: 700 }, t);
    assert.equal((await call('GET', `/loans/${id}`, null, t)).body.status, 'closed');
  } finally { server.close(); }
});

test('advice without data prompts for logging', () => {
  assert.match(ruleBasedAdvice({ has_data: false, items: [], factors: {} }), /Log at least/);
});
