const PERIODS_PER_YEAR = { daily: 365, weekly: 52, monthly: 12 };

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function addPeriod(dateStr, frequency, count) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (frequency === 'daily') dt.setUTCDate(dt.getUTCDate() + count);
  else if (frequency === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7 * count);
  else {
    const day = dt.getUTCDate();
    dt.setUTCDate(1);
    dt.setUTCMonth(dt.getUTCMonth() + count);
    const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
    dt.setUTCDate(Math.min(day, last));
  }
  return dt.toISOString().slice(0, 10);
}

/**
 * Total repayable and per-installment amount.
 * flat: interest_rate is a % of principal for the whole loan (10 => total = principal * 1.10)
 * reducing: interest_rate is an annual % on the declining balance (standard PMT amortisation)
 */
export function installmentAmount({ principal, interest_rate, interest_type, term_count, frequency }) {
  if (interest_type === 'flat') {
    return (principal * (1 + interest_rate / 100)) / term_count;
  }
  const r = interest_rate / 100 / PERIODS_PER_YEAR[frequency];
  if (r === 0) return principal / term_count;
  return (principal * r) / (1 - Math.pow(1 + r, -term_count));
}

export function generateSchedule(loan) {
  const per = round2(installmentAmount(loan));
  const total = loan.interest_type === 'flat'
    ? round2(loan.principal * (1 + loan.interest_rate / 100))
    : round2(per * loan.term_count);
  const rows = [];
  let allocated = 0;
  for (let i = 1; i <= loan.term_count; i++) {
    const amount = i === loan.term_count ? round2(total - allocated) : per;
    allocated = round2(allocated + amount);
    rows.push({ seq: i, due_date: addPeriod(loan.start_date, loan.frequency, i), amount_due: amount });
  }
  return rows;
}

export const totalRepayable = (loan) => generateSchedule(loan).reduce((s, r) => s + r.amount_due, 0);

export function installmentStatus(inst, today) {
  if (inst.amount_paid >= inst.amount_due - 0.005) return 'paid';
  if (inst.due_date < today) return 'overdue';
  return inst.amount_paid > 0 ? 'partial' : 'pending';
}
