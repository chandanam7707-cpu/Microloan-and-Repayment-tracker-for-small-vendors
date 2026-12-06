import { round2 } from './schedule.js';

export const LATE_FEE_TYPES = ['none', 'flat', 'percent'];

/**
 * Late fee for ONE installment. A fee is charged once per overdue installment:
 *   flat    -> a fixed rupee amount
 *   percent -> a % of the part of that installment that is still unpaid
 * `loan` only needs { late_fee_type, late_fee_value }; missing/unknown means no fee.
 */
export function lateFeeFor(inst, loan, today) {
  const type = loan?.late_fee_type;
  const value = Number(loan?.late_fee_value) || 0;
  if (!type || type === 'none' || value <= 0) return 0;
  const unpaid = (Number(inst.amount_due) || 0) - (Number(inst.amount_paid) || 0);
  if (unpaid <= 0.005) return 0;
  if (!(inst.due_date < today)) return 0;
  if (type === 'flat') return round2(value);
  if (type === 'percent') return round2((unpaid * value) / 100);
  return 0;
}

/** Sum of late fees over a loan's installments. */
export const lateFeeTotal = (installments, loan, today) =>
  round2(installments.reduce((s, i) => s + lateFeeFor(i, loan, today), 0));
