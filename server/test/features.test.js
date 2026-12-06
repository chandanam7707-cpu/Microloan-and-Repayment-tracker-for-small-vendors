import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { openDb } from '../db.js';
import { createApp } from '../app.js';
import { seedDemo } from '../seed.js';
import { addPeriod } from '../services/schedule.js';
import { todayStr } from '../services/forecast.js';

const tmpUrl = (tag) => 'file:' + path.join(os.tmpdir(), `vlt-${tag}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.db`).replace(/\\/g, '/');

/** Boot an app on a temp file DB, register a user, and hand back a `call` helper. */
async function harness(fn, { seed = false } = {}) {
  const db = await openDb(tmpUrl('feat'));
  if (seed) await seedDemo(db);
  const server = createApp(db).listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, url, body, token) => {
    const r = await fetch(base + url, {
      method, headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: body && JSON.stringify(body),
    });
    const type = r.headers.get('content-type') || '';
    return {
      status: r.status, headers: r.headers,
      body: r.status === 204 ? null : type.includes('json') ? await r.json() : await r.text(),
    };
  };
  try {
    const reg = await call('POST', '/auth/register', { name: 'Asha', phone: '070', email: 'asha@x.com', password: 'secret1' });
    await fn({ call, t: reg.body.token, db });
  } finally { server.close(); db.close(); }
}

test('health needs no auth', () => harness(async ({ call }) => {
  const r = await call('GET', '/health');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true });
}));

test('profile patch and password change', () => harness(async ({ call, t }) => {
  let r = await call('PATCH', '/auth/me', { name: '  New Name  ', phone: '0711' }, t);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { id: r.body.id, name: 'New Name', phone: '0711', email: 'asha@x.com' });
  assert.equal((await call('PATCH', '/auth/me', { name: '   ' }, t)).status, 400);
  r = await call('PATCH', '/auth/me', { phone: '' }, t);
  assert.equal(r.body.name, 'New Name');
  assert.equal(r.body.phone, '');
  assert.equal((await call('GET', '/auth/me', null, t)).body.name, 'New Name');

  assert.equal((await call('POST', '/auth/password', { current_password: 'nope', new_password: 'another1' }, t)).status, 401);
  assert.equal((await call('POST', '/auth/password', { current_password: 'secret1', new_password: '123' }, t)).status, 400);
  assert.equal((await call('POST', '/auth/password', { current_password: 'secret1', new_password: 'another1' }, t)).status, 204);
  assert.equal((await call('POST', '/auth/login', { email: 'asha@x.com', password: 'secret1' })).status, 401);
  assert.equal((await call('POST', '/auth/login', { email: 'asha@x.com', password: 'another1' })).status, 200);
  assert.equal((await call('PATCH', '/auth/me', { name: 'x' })).status, 401);
}));

test('loan notes, summary fields, patch and preview', () => harness(async ({ call, t }) => {
  const input = { principal: 12000, interest_rate: 18, interest_type: 'reducing', term_count: 6, frequency: 'monthly', start_date: todayStr() };
  const pv = await call('POST', '/loans/preview', input, t);
  assert.equal(pv.status, 200);
  assert.equal(pv.body.schedule.length, 6);
  assert.deepEqual(Object.keys(pv.body.schedule[0]), ['seq', 'due_date', 'amount_due']);

  const created = await call('POST', '/loans', { ...input, lender: '  Bank  ', notes: 'for stock' }, t);
  assert.equal(created.status, 201);
  const l = created.body;
  assert.equal(l.lender, 'Bank');
  assert.equal(l.notes, 'for stock');
  assert.equal(l.installment_amount, undefined);
  assert.equal(pv.body.total_repayable, l.total_repayable);
  assert.equal(pv.body.total_interest, l.total_interest);
  assert.equal(pv.body.end_date, l.end_date);
  assert.equal(pv.body.end_date, addPeriod(todayStr(), 'monthly', 6));
  const detail = (await call('GET', `/loans/${l.id}`, null, t)).body;
  assert.equal(pv.body.installment_amount, detail.installments[0].amount_due);
  assert.deepEqual(pv.body.schedule.map((s) => [s.seq, s.due_date, s.amount_due]), detail.installments.map((s) => [s.seq, s.due_date, s.amount_due]));
  assert.equal(l.paid_count, 0);
  assert.equal(l.installment_count, 6);
  assert.equal(l.progress_pct, 0);
  assert.ok(l.created_at);
  assert.equal(detail.notes, 'for stock');

  // preview wrote nothing, validates like create, lender optional
  assert.equal((await call('GET', '/loans', null, t)).body.length, 1);
  assert.equal((await call('POST', '/loans/preview', { ...input, principal: -1 }, t)).status, 400);
  assert.equal((await call('POST', '/loans', { ...input }, t)).status, 400); // lender required
  assert.equal((await call('POST', '/loans', { ...input, lender: 'x'.repeat(101) }, t)).status, 400);

  // progress
  await call('POST', `/loans/${l.id}/payments`, { amount: l.total_repayable / 2 }, t);
  const mid = (await call('GET', `/loans/${l.id}`, null, t)).body;
  assert.equal(mid.progress_pct, 50);
  assert.equal(mid.paid_count, 3);

  // patch
  let r = await call('PATCH', `/loans/${l.id}`, { lender: 'Other Bank', notes: '' , principal: 1 }, t);
  assert.equal(r.status, 200);
  assert.equal(r.body.lender, 'Other Bank');
  assert.equal(r.body.notes, null);
  assert.equal(r.body.principal, 12000);
  assert.equal((await call('PATCH', `/loans/${l.id}`, { lender: ' ' }, t)).status, 400);
  assert.equal((await call('PATCH', '/loans/9999', { lender: 'x' }, t)).status, 404);
}));

test('deleting a payment re-allocates the remaining ones', () => harness(async ({ call, t }) => {
  const today = todayStr();
  const loan = (await call('POST', '/loans', { lender: 'MFI', principal: 1000, interest_rate: 10, interest_type: 'flat', term_count: 4, frequency: 'weekly', start_date: today }, t)).body;
  const p1 = (await call('POST', `/loans/${loan.id}/payments`, { amount: 300, paid_on: today }, t)).body.id;
  const p2 = (await call('POST', `/loans/${loan.id}/payments`, { amount: 100, paid_on: today, note: 'second' }, t)).body.id;
  let d = (await call('GET', `/loans/${loan.id}`, null, t)).body;
  assert.deepEqual(d.installments.map((i) => i.amount_paid), [275, 125, 0, 0]);
  assert.equal(d.payments.find((p) => p.id === p2).note, 'second');

  const r = await call('DELETE', `/loans/${loan.id}/payments/${p1}`, null, t);
  assert.equal(r.status, 200);
  assert.equal(r.body.loan.total_paid, 100);
  assert.equal(r.body.loan.outstanding, 1000);
  d = (await call('GET', `/loans/${loan.id}`, null, t)).body;
  assert.deepEqual(d.installments.map((i) => i.amount_paid), [100, 0, 0, 0]);
  assert.equal(d.installments[0].status, 'partial');
  assert.equal(d.payments.length, 1);

  assert.equal((await call('DELETE', `/loans/${loan.id}/payments/${p1}`, null, t)).status, 404);
  const other = (await call('POST', '/loans', { lender: 'B', principal: 100, term_count: 1 }, t)).body;
  assert.equal((await call('DELETE', `/loans/${other.id}/payments/${p2}`, null, t)).status, 404); // wrong loan

  // another user cannot delete it
  const t2 = (await call('POST', '/auth/register', { name: 'B', email: 'b@x.com', password: 'secret2' })).body.token;
  assert.equal((await call('DELETE', `/loans/${loan.id}/payments/${p2}`, null, t2)).status, 404);

  // a closed loan reopens when a payment is removed
  const full = (await call('POST', `/loans/${other.id}/payments`, { amount: 100 }, t)).body;
  assert.equal(full.loan.status, 'closed');
  const re = await call('DELETE', `/loans/${other.id}/payments/${full.id}`, null, t);
  assert.equal(re.body.loan.status, 'active');
  assert.equal(re.body.loan.outstanding, 100);
}));

test('cash patch, filters and categories', () => harness(async ({ call, t }) => {
  const today = todayStr();
  const mk = (b) => call('POST', '/cash', b, t).then((r) => r.body);
  const a = await mk({ type: 'income', amount: 500, category: 'sales', note: 'Morning Rush' });
  await mk({ type: 'expense', amount: 200, category: 'stock' });
  await mk({ type: 'expense', amount: 50, category: 'stock', note: '100% fresh_fish' });
  await mk({ type: 'expense', amount: 30 });
  await mk({ type: 'expense', amount: 999, category: 'old', date: addPeriod(today, 'daily', -60) });

  let r = await call('PATCH', `/cash/${a.id}`, { amount: 650, category: 'tea', note: null }, t);
  assert.equal(r.status, 200);
  assert.equal(r.body.amount, 650);
  assert.equal(r.body.category, 'tea');
  assert.equal(r.body.note, null);
  assert.equal(r.body.type, 'income');
  assert.equal((await call('PATCH', `/cash/${a.id}`, { amount: 0 }, t)).status, 400);
  assert.equal((await call('PATCH', `/cash/${a.id}`, { type: 'gift' }, t)).status, 400);
  assert.equal((await call('PATCH', `/cash/${a.id}`, { date: 'nope' }, t)).status, 400);
  assert.equal((await call('PATCH', '/cash/99999', { amount: 1 }, t)).status, 404);
  const t2 = (await call('POST', '/auth/register', { name: 'B', email: 'b@x.com', password: 'secret2' })).body.token;
  assert.equal((await call('PATCH', `/cash/${a.id}`, { amount: 1 }, t2)).status, 404);

  assert.equal((await call('GET', '/cash?type=income', null, t)).body.length, 1);
  assert.equal((await call('GET', '/cash?type=expense', null, t)).body.length, 4);
  assert.equal((await call('GET', '/cash?type=bad', null, t)).status, 400);
  assert.deepEqual((await call('GET', '/cash?q=STOCK', null, t)).body.map((e) => e.amount).sort(), [200, 50]);
  assert.equal((await call('GET', '/cash?q=fresh_fish', null, t)).body.length, 1);
  assert.equal((await call('GET', '/cash?q=%25', null, t)).body.length, 1); // literal %, not a wildcard
  assert.equal((await call('GET', '/cash?limit=2', null, t)).body.length, 2);
  assert.equal((await call('GET', '/cash', null, t)).body.length, 5);

  const cats = (await call('GET', '/cash/categories?days=30', null, t)).body;
  assert.deepEqual(cats, [
    { type: 'income', category: 'tea', total: 650, count: 1 },
    { type: 'expense', category: 'stock', total: 250, count: 2 },
    { type: 'expense', category: 'Other', total: 30, count: 1 },
  ]);
  assert.equal((await call('GET', '/cash/categories?days=90', null, t)).body.length, 4);
}));

test('activity is a merged newest-first timeline', () => harness(async ({ call, t }) => {
  const today = todayStr();
  const y = addPeriod(today, 'daily', -1);
  const loan = (await call('POST', '/loans', { lender: 'MFI', principal: 1000, term_count: 4, start_date: today }, t)).body;
  await call('POST', '/cash', { type: 'income', amount: 10, category: 'sales', date: y }, t);
  await call('POST', `/loans/${loan.id}/payments`, { amount: 50, paid_on: y }, t);
  await call('POST', '/cash', { type: 'expense', amount: 20, date: today }, t);
  await call('POST', `/loans/${loan.id}/payments`, { amount: 60, paid_on: today }, t);

  const r = await call('GET', '/activity', null, t);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.map((x) => [x.kind, x.date, x.amount, x.label, x.loan_id]), [
    ['payment', today, 60, 'MFI', loan.id],
    ['expense', today, 20, 'expense', null],
    ['payment', y, 50, 'MFI', loan.id],
    ['income', y, 10, 'sales', null],
  ]);
  assert.deepEqual(Object.keys(r.body[0]), ['kind', 'id', 'date', 'amount', 'label', 'loan_id']);
  assert.equal((await call('GET', '/activity?limit=2', null, t)).body.length, 2);
}));

test('dashboard new fields', () => harness(async ({ call, t }) => {
  const today = todayStr();
  let d = (await call('GET', '/dashboard', null, t)).body;
  assert.equal(d.next_due, null);
  assert.equal(d.logging_streak, 0);
  assert.equal(d.spark.length, 14);
  assert.equal(d.paid_this_month, 0);
  assert.equal(d.user.name, 'Asha');

  for (const n of [1, 2, 3, 5]) { // streak counts back from yesterday: 1,2,3 (gap at 4)
    await call('POST', '/cash', { type: 'income', amount: 1000, date: addPeriod(today, 'daily', -n) }, t);
    await call('POST', '/cash', { type: 'expense', amount: 400, date: addPeriod(today, 'daily', -n) }, t);
  }
  const loan = (await call('POST', '/loans', { lender: 'MFI', principal: 1000, term_count: 4, frequency: 'weekly', start_date: addPeriod(today, 'daily', -10) }, t)).body;
  await call('POST', `/loans/${loan.id}/payments`, { amount: 100 }, t);
  const closed = (await call('POST', '/loans', { lender: 'Done', principal: 100, term_count: 1, start_date: addPeriod(today, 'daily', -30) }, t)).body;
  await call('POST', `/loans/${closed.id}/payments`, { amount: 100 }, t);

  d = (await call('GET', '/dashboard', null, t)).body;
  assert.equal(d.logging_streak, 3);
  assert.equal(d.income_30d, 4000);
  assert.equal(d.expense_30d, 1600);
  assert.equal(d.net_cash_30d, 2400);
  assert.equal(d.spark.length, 14);
  assert.equal(d.spark.at(-1).date, today);
  assert.equal(d.spark.at(-2).net, 600);
  assert.equal(d.paid_this_month, 200);
  assert.equal(d.active_loans, 1);
  assert.equal(d.overdue_installments, 1);
  assert.deepEqual(d.next_due, { id: d.next_due.id, loan_id: loan.id, lender: 'MFI', due_date: addPeriod(today, 'daily', -3), amount: 150 });
  assert.equal(d.upcoming[0].amount, 150);
  assert.equal(d.upcoming[0].status, 'overdue');
  assert.ok(d.upcoming.every((u) => u.lender === 'MFI')); // closed loans excluded

  // logging today extends the streak
  await call('POST', '/cash', { type: 'income', amount: 1, date: today }, t);
  assert.equal((await call('GET', '/dashboard', null, t)).body.logging_streak, 4);
}));

test('csv exports', () => harness(async ({ call, t }) => {
  const today = todayStr();
  await call('POST', '/cash', { type: 'income', amount: 12.5, category: 'sales, "special"', note: 'line1\nline2', date: today }, t);
  await call('POST', '/cash', { type: 'expense', amount: 3, note: '=SUM(A1)', date: today }, t);
  const loan = (await call('POST', '/loans', { lender: 'Acme, Inc', principal: 100, term_count: 2, start_date: today }, t)).body;
  await call('POST', `/loans/${loan.id}/payments`, { amount: 60 }, t);

  let r = await call('GET', '/export/cash.csv', null, t);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/csv/);
  assert.match(r.headers.get('content-disposition'), /^attachment; filename="cash\.csv"$/);
  assert.equal(r.body.split('\r\n')[0], 'date,type,category,amount,note');
  assert.ok(r.body.includes(`${today},income,"sales, ""special""",12.5,"line1\nline2"`));
  assert.ok(r.body.includes(",'=SUM(A1)"));

  r = await call('GET', '/export/loans.csv', null, t);
  assert.match(r.headers.get('content-type'), /^text\/csv/);
  assert.match(r.headers.get('content-disposition'), /attachment/);
  const lines = r.body.trim().split('\r\n');
  assert.equal(lines[0], 'lender,seq,due_date,amount_due,amount_paid,status');
  assert.equal(lines.length, 3);
  assert.equal(lines[1], `"Acme, Inc",1,${addPeriod(today, 'weekly', 1)},50,50,paid`);
  assert.equal(lines[2], `"Acme, Inc",2,${addPeriod(today, 'weekly', 2)},50,10,partial`);
  assert.equal((await call('GET', '/export/cash.csv')).status, 401);
}));

test('hardening: caps and malformed bodies', () => harness(async ({ call, t }) => {
  assert.equal((await call('POST', '/cash', { type: 'income', amount: 1, category: 'c'.repeat(51) }, t)).status, 400);
  assert.equal((await call('POST', '/cash', { type: 'income', amount: 1, note: 'n'.repeat(501) }, t)).status, 400);
  assert.equal((await call('POST', '/cash', { type: 'income', amount: 1, category: { a: 1 } }, t)).status, 400);
  const c = (await call('POST', '/cash', { type: 'income', amount: 1, category: '  tea  ', note: '   ' }, t)).body;
  assert.equal(c.category, 'tea');
  assert.equal(c.note, null);
  const big = await call('POST', '/cash', { type: 'income', amount: 1, note: 'x'.repeat(200_000) }, t);
  assert.equal(big.status, 413);
}));

test('seeded demo is rich and has exactly one overdue installment', () => harness(async ({ call, db }) => {
  const login = await call('POST', '/auth/login', { email: 'demo@vendor.com', password: 'demo123' });
  assert.equal(login.status, 200);
  const t = login.body.token;
  const loans = (await call('GET', '/loans', null, t)).body;
  assert.equal(loans.length, 3);
  assert.deepEqual(loans.map((l) => l.status).sort(), ['active', 'active', 'closed']);
  assert.equal(loans.reduce((s, l) => s + l.overdue_count, 0), 1);
  const sahayog = loans.find((l) => l.lender === 'Sahayog Self-Help Group');
  assert.equal(sahayog.paid_count, 1);
  assert.equal(sahayog.overdue_count, 1);
  assert.equal(loans.find((l) => l.lender === 'Community MFI').overdue_count, 0);
  const cats = (await call('GET', '/cash/categories?days=60', null, t)).body.map((c) => c.category);
  for (const c of ['sales', 'stock', 'transport', 'rent', 'food']) assert.ok(cats.includes(c), c);
  assert.ok((await call('GET', '/cash?q=wholesaler', null, t)).body.length > 0);
  assert.ok((await call('GET', '/dashboard', null, t)).body.logging_streak >= 56);
  assert.equal(await seedDemo(db), false); // guard: already seeded
}, { seed: true }));

test('migrations: idempotent and upgrade an old-schema database', async () => {
  const url = tmpUrl('mig');
  const cols = async (c, table) => (await c.execute(`PRAGMA table_info(${table})`)).rows.map((r) => r.name);

  // database created by the previous release (no notes / created_at)
  const old = createClient({ url });
  await old.executeMultiple(`
    CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL);
    CREATE TABLE loans(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, lender TEXT NOT NULL, principal REAL NOT NULL,
      interest_rate REAL NOT NULL, interest_type TEXT NOT NULL, term_count INTEGER NOT NULL, frequency TEXT NOT NULL, start_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE installments(id INTEGER PRIMARY KEY AUTOINCREMENT, loan_id INTEGER NOT NULL, seq INTEGER NOT NULL, due_date TEXT NOT NULL,
      amount_due REAL NOT NULL, amount_paid REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending');
    CREATE TABLE payments(id INTEGER PRIMARY KEY AUTOINCREMENT, loan_id INTEGER NOT NULL, amount REAL NOT NULL, paid_on TEXT NOT NULL, note TEXT);
    CREATE TABLE cash_entries(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL,
      category TEXT, amount REAL NOT NULL, note TEXT);
    INSERT INTO users(name, email, password_hash) VALUES ('Old', 'old@x.com', 'h');
    INSERT INTO loans(user_id, lender, principal, interest_rate, interest_type, term_count, frequency, start_date)
      VALUES (1, 'Legacy', 100, 0, 'flat', 1, 'weekly', '2026-01-01');
    INSERT INTO cash_entries(user_id, date, type, amount) VALUES (1, '2026-01-01', 'income', 5);
  `);
  assert.ok(!(await cols(old, 'loans')).includes('notes'));
  old.close();

  const db1 = await openDb(url);
  db1.close();
  const db2 = await openDb(url); // second open must not fail on duplicate columns
  const check = createClient({ url });
  try {
    assert.ok((await cols(check, 'loans')).includes('notes'));
    assert.ok((await cols(check, 'loans')).includes('created_at'));
    assert.ok((await cols(check, 'cash_entries')).includes('created_at'));
    assert.ok((await cols(check, 'payments')).includes('created_at'));
    assert.equal((await db2.get('SELECT lender, notes, created_at FROM loans')).lender, 'Legacy');
    assert.equal((await db2.all('SELECT * FROM cash_entries')).length, 1);

    // the upgraded DB is fully usable through the API (legacy rows with NULL created_at included)
    const app = createApp(db2).listen(0);
    const base = `http://localhost:${app.address().port}/api`;
    const j = (u, o) => fetch(base + u, o).then((r) => r.json());
    const reg = await j('/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'N', email: 'n@x.com', password: 'secret1' }) });
    assert.ok(reg.token);
    app.close();
  } finally { check.close(); db2.close(); }
});
