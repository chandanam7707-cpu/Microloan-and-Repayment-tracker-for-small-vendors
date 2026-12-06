import { round2 } from './schedule.js';
import { lateFeeFor } from './fees.js';

const dayNumber = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};
/** Whole days from `a` to `b` (negative when b is earlier). */
export const daysBetween = (a, b) => dayNumber(b) - dayNumber(a);

/**
 * Turn unpaid-installment rows (installment fields + loan fields joined) into reminders.
 * overdue: due before today. due_soon: due today .. today+windowDays.
 */
export function buildReminders(rows, today, windowDays = 3) {
  const overdue = [];
  const dueSoon = [];
  for (const r of rows) {
    const amount = round2((Number(r.amount_due) || 0) - (Number(r.amount_paid) || 0));
    if (amount <= 0.005) continue;
    const days = daysBetween(today, r.due_date); // negative = overdue
    if (days > windowDays) continue;
    const item = {
      installment_id: r.id, loan_id: r.loan_id, lender: r.lender, lender_phone: r.lender_phone || null,
      seq: r.seq, due_date: r.due_date, amount, days, late_fee: lateFeeFor(r, r, today),
    };
    (days < 0 ? overdue : dueSoon).push(item);
  }
  overdue.sort((a, b) => a.days - b.days || a.loan_id - b.loan_id);
  dueSoon.sort((a, b) => a.days - b.days || a.loan_id - b.loan_id);
  return {
    today,
    window_days: windowDays,
    overdue,
    due_soon: dueSoon,
    count: overdue.length + dueSoon.length,
    overdue_amount: round2(overdue.reduce((s, x) => s + x.amount, 0)),
    late_fees_total: round2(overdue.reduce((s, x) => s + x.late_fee, 0)),
  };
}
