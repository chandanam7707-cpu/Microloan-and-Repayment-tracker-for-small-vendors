import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lateFeeFor, lateFeeTotal } from '../services/fees.js';
import { buildReminders, daysBetween } from '../services/reminders.js';

const inst = (due_date, amount_due, amount_paid = 0) => ({ due_date, amount_due, amount_paid });

test('no fee policy means no late fee', () => {
  assert.equal(lateFeeFor(inst('2026-01-01', 1000), { late_fee_type: 'none', late_fee_value: 50 }, '2026-02-01'), 0);
  assert.equal(lateFeeFor(inst('2026-01-01', 1000), {}, '2026-02-01'), 0);
  assert.equal(lateFeeFor(inst('2026-01-01', 1000), { late_fee_type: 'flat', late_fee_value: 0 }, '2026-02-01'), 0);
});

test('flat fee is charged once per overdue installment', () => {
  const loan = { late_fee_type: 'flat', late_fee_value: 50 };
  assert.equal(lateFeeFor(inst('2026-01-01', 1000), loan, '2026-01-02'), 50);
  assert.equal(lateFeeFor(inst('2026-01-01', 1000), loan, '2026-06-01'), 50); // does not keep growing
  assert.equal(lateFeeTotal([inst('2026-01-01', 1000), inst('2026-01-08', 1000), inst('2026-03-01', 1000)], loan, '2026-02-01'), 100);
});

test('percent fee applies to the unpaid part only', () => {
  const loan = { late_fee_type: 'percent', late_fee_value: 2 };
  assert.equal(lateFeeFor(inst('2026-01-01', 1000, 0), loan, '2026-01-05'), 20);
  assert.equal(lateFeeFor(inst('2026-01-01', 1000, 500), loan, '2026-01-05'), 10);
});

test('no fee when not yet due, due today, or fully paid', () => {
  const loan = { late_fee_type: 'flat', late_fee_value: 50 };
  assert.equal(lateFeeFor(inst('2026-01-10', 1000), loan, '2026-01-05'), 0);
  assert.equal(lateFeeFor(inst('2026-01-05', 1000), loan, '2026-01-05'), 0);
  assert.equal(lateFeeFor(inst('2026-01-01', 1000, 1000), loan, '2026-01-05'), 0);
});

test('daysBetween counts whole days across month ends', () => {
  assert.equal(daysBetween('2026-01-30', '2026-02-02'), 3);
  assert.equal(daysBetween('2026-02-02', '2026-01-30'), -3);
  assert.equal(daysBetween('2026-05-05', '2026-05-05'), 0);
});

test('reminders split overdue vs due soon and skip far-off or paid installments', () => {
  const base = { lender: 'MFI', lender_phone: '999', late_fee_type: 'flat', late_fee_value: 25 };
  const rows = [
    { ...base, id: 1, loan_id: 1, seq: 1, due_date: '2026-01-01', amount_due: 500, amount_paid: 100 }, // overdue 4 days
    { ...base, id: 2, loan_id: 1, seq: 2, due_date: '2026-01-05', amount_due: 500, amount_paid: 0 }, // due today
    { ...base, id: 3, loan_id: 1, seq: 3, due_date: '2026-01-07', amount_due: 500, amount_paid: 0 }, // in 2 days
    { ...base, id: 4, loan_id: 1, seq: 4, due_date: '2026-01-20', amount_due: 500, amount_paid: 0 }, // too far
    { ...base, id: 5, loan_id: 1, seq: 5, due_date: '2026-01-02', amount_due: 500, amount_paid: 500 }, // paid
  ];
  const r = buildReminders(rows, '2026-01-05', 3);
  assert.equal(r.overdue.length, 1);
  assert.equal(r.overdue[0].amount, 400);
  assert.equal(r.overdue[0].days, -4);
  assert.equal(r.overdue[0].late_fee, 25);
  assert.deepEqual(r.due_soon.map((x) => x.seq), [2, 3]);
  assert.equal(r.count, 3);
  assert.equal(r.overdue_amount, 400);
  assert.equal(r.late_fees_total, 25);
});
