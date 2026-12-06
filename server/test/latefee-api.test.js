import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { addPeriod } from '../services/schedule.js';
import { todayStr } from '../services/forecast.js';

const tmpUrl = () => 'file:' + path.join(os.tmpdir(), `vlt-fee-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`).replace(/\\/g, '/');

async function harness(fn) {
  const db = await openDb(tmpUrl());
  const server = createApp(db).listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  };
  try {
    const reg = await call('POST', '/auth/register', { name: 'Asha', email: 'asha@x.com', password: 'secret1' });
    await fn({ call, t: reg.body.token });
  } finally { server.close(); db.close(); }
}

const overdueLoan = (extra = {}) => ({
  lender: 'MFI', principal: 1000, interest_rate: 0, interest_type: 'flat', term_count: 4, frequency: 'weekly',
  start_date: addPeriod(todayStr(), 'daily', -21), ...extra, // installments 1-2 overdue, 3 due today-ish
});

test('loan stores lender phone and late-fee policy; accrues a flat fee per overdue installment', () => harness(async ({ call, t }) => {
  const r = await call('POST', '/loans', overdueLoan({ lender_phone: '98765 43210', late_fee_type: 'flat', late_fee_value: 40 }), t);
  assert.equal(r.status, 201);
  assert.equal(r.body.lender_phone, '98765 43210');
  assert.equal(r.body.late_fee_type, 'flat');
  assert.ok(r.body.overdue_count >= 2);
  assert.equal(r.body.late_fee_accrued, r.body.overdue_count * 40);
  assert.equal(r.body.outstanding_with_fees, r.body.outstanding + r.body.late_fee_accrued);
}));

test('loans without a policy have zero late fee', () => harness(async ({ call, t }) => {
  const r = await call('POST', '/loans', overdueLoan(), t);
  assert.equal(r.body.late_fee_accrued, 0);
  assert.equal(r.body.late_fee_type, 'none');
}));

test('late-fee validation', () => harness(async ({ call, t }) => {
  assert.equal((await call('POST', '/loans', overdueLoan({ late_fee_type: 'bogus' }), t)).status, 400);
  assert.equal((await call('POST', '/loans', overdueLoan({ late_fee_type: 'flat' }), t)).status, 400); // value required
  assert.equal((await call('POST', '/loans', overdueLoan({ late_fee_type: 'percent', late_fee_value: 150 }), t)).status, 400);
}));

test('PATCH can change the late-fee policy and phone', () => harness(async ({ call, t }) => {
  const l = await call('POST', '/loans', overdueLoan(), t);
  const r = await call('PATCH', `/loans/${l.body.id}`, { late_fee_type: 'percent', late_fee_value: 5, lender_phone: '111' }, t);
  assert.equal(r.status, 200);
  assert.equal(r.body.late_fee_type, 'percent');
  assert.equal(r.body.lender_phone, '111');
  assert.ok(r.body.late_fee_accrued > 0);
}));

test('reminders list overdue and due-soon installments with phone and fee', () => harness(async ({ call, t }) => {
  await call('POST', '/loans', overdueLoan({ lender_phone: '555', late_fee_type: 'flat', late_fee_value: 10 }), t);
  const r = await call('GET', '/reminders', null, t);
  assert.equal(r.status, 200);
  assert.ok(r.body.overdue.length >= 2);
  assert.equal(r.body.overdue[0].lender_phone, '555');
  assert.equal(r.body.overdue[0].late_fee, 10);
  assert.equal(r.body.count, r.body.overdue.length + r.body.due_soon.length);
  assert.equal((await call('GET', '/reminders')).status, 401);
}));
