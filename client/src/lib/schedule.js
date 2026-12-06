import { addDays, parseDate, toISO } from './format.js';

const PER_YEAR = { daily: 365, weekly: 52, monthly: 12 };
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function addPeriod(iso, freq, n) {
  if (freq === 'daily') return addDays(iso, n);
  if (freq === 'weekly') return addDays(iso, 7 * n);
  const d = parseDate(iso); const day = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
}

/** Client-side mirror of the server schedule maths, used only if /loans/preview is unavailable. */
export function localPreview({ principal, interest_rate = 0, interest_type = 'flat', term_count, frequency = 'weekly', start_date }) {
  const P = Number(principal); const n = Math.floor(Number(term_count)); const rate = Number(interest_rate) || 0;
  if (!(P > 0) || !(n > 0)) return null;
  let per;
  if (interest_type === 'flat') per = (P * (1 + rate / 100)) / n;
  else {
    const r = rate / 100 / PER_YEAR[frequency];
    per = r === 0 ? P / n : (P * r) / (1 - Math.pow(1 + r, -n));
  }
  per = r2(per);
  const total = interest_type === 'flat' ? r2(P * (1 + rate / 100)) : r2(per * n);
  let acc = 0;
  const schedule = Array.from({ length: Math.min(n, 400) }, (_, i) => {
    const amount = i === n - 1 ? r2(total - acc) : per;
    acc = r2(acc + amount);
    return { seq: i + 1, due_date: addPeriod(start_date, frequency, i + 1), amount_due: amount };
  });
  return { installment_amount: per, total_repayable: total, total_interest: r2(total - P), end_date: schedule[schedule.length - 1]?.due_date, schedule };
}
