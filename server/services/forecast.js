import { addPeriod, round2, installmentAmount as installmentFor } from './schedule.js';

export const todayStr = () => new Date().toISOString().slice(0, 10);
const weekday = (dateStr) => new Date(dateStr + 'T00:00:00Z').getUTCDay();
const FREQ_DAYS = { daily: 1, weekly: 7, monthly: 30 };

/** Net cash per calendar day over the last `days` days (zeros included). */
export async function dailyNet(db, userId, days = 56, today = todayStr()) {
  const from = addPeriod(today, 'daily', -(days - 1));
  const rows = await db.all(
    `SELECT date, SUM(CASE WHEN type='income' THEN amount ELSE -amount END) AS net
     FROM cash_entries WHERE user_id = ? AND date BETWEEN ? AND ? GROUP BY date`,
    [userId, from, today]
  );
  const map = new Map(rows.map((r) => [r.date, r.net]));
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = addPeriod(from, 'daily', i);
    out.push({ date: d, net: map.get(d) ?? 0 });
  }
  return out;
}

/** Drop leading days before the first logged entry so new users aren't averaged against empty history. */
export async function activeSeries(db, userId, days = 56, today = todayStr()) {
  const s = await dailyNet(db, userId, days, today);
  const first = s.findIndex((x) => x.net !== 0);
  return first === -1 ? [] : s.slice(first);
}

export function stats(series) {
  const active = series.filter((s) => s.net !== 0);
  const n = series.length;
  const mean = n ? series.reduce((s, x) => s + x.net, 0) / n : 0;
  const variance = n ? series.reduce((s, x) => s + (x.net - mean) ** 2, 0) / n : 0;
  const std = Math.sqrt(variance);
  return { mean, std, cv: mean > 0 ? std / mean : (std > 0 ? 3 : 0), hasData: active.length >= 3 };
}

/** Weekday-seasonal projection for the next `horizon` days (weighted: recent weeks count more). */
export function projectDaily(series, horizon = 30, today = todayStr()) {
  const overall = stats(series).mean;
  const buckets = Array.from({ length: 7 }, () => ({ w: 0, s: 0 }));
  series.forEach((x, i) => {
    const wt = 1 + i / series.length; // 1..2, newer = heavier
    const b = buckets[weekday(x.date)];
    b.w += wt; b.s += x.net * wt;
  });
  const out = [];
  for (let i = 0; i < horizon; i++) {
    const d = addPeriod(today, 'daily', i);
    const b = buckets[weekday(d)];
    out.push({ date: d, net: round2(b.w ? b.s / b.w : overall) });
  }
  return out;
}

/** Compare projected cash against unpaid installments. */
export async function affordability(db, userId, today = todayStr()) {
  const series = await activeSeries(db, userId, 56, today);
  const st = stats(series);
  const projection = projectDaily(series, 60, today);
  const insts = await db.all(
    `SELECT i.*, l.lender FROM installments i JOIN loans l ON l.id = i.loan_id
     WHERE l.user_id = ? AND l.status = 'active' AND i.amount_paid < i.amount_due - 0.005
     ORDER BY i.due_date, i.id`,
    [userId]
  );

  // cash available to cover each date = all projected net up to that date (shared across loans, cumulative demand)
  let cumulativeDemand = 0;
  const items = insts.map((i) => {
    const remaining = round2(i.amount_due - i.amount_paid);
    cumulativeDemand += remaining;
    const overdue = i.due_date < today;
    const expected = round2(projection.filter((p) => p.date <= i.due_date).reduce((s, p) => s + p.net, 0));
    const coverage = cumulativeDemand > 0 ? expected / cumulativeDemand : 1;
    let level = coverage >= 1.5 ? 'green' : coverage >= 1 ? 'amber' : 'red';
    if (overdue) level = 'red';
    return {
      installment_id: i.id, loan_id: i.loan_id, lender: i.lender, due_date: i.due_date,
      remaining, expected_cash: expected, cumulative_due: round2(cumulativeDemand),
      coverage: round2(coverage), shortfall: round2(Math.max(0, cumulativeDemand - expected)),
      overdue, level,
    };
  });
  return { avg_daily_net: round2(st.mean), volatility: round2(st.cv), has_data: st.hasData, items, projection: projection.slice(0, 30) };
}

/** Recommend repayment options sized to a share of expected net cash per period. */
export async function suggestSchedules(db, userId, { principal, interest_rate, interest_type }, share = 0.35, today = todayStr()) {
  const st = stats(await activeSeries(db, userId, 56, today));
  return ['daily', 'weekly', 'monthly'].map((frequency) => {
    const perPeriodNet = st.mean * FREQ_DAYS[frequency];
    const safe = round2(Math.max(0, perPeriodNet * share));
    let found = null;
    if (safe > 0) {
      const maxTerms = { daily: 365, weekly: 104, monthly: 36 }[frequency];
      for (let n = 1; n <= maxTerms; n++) {
        const amt = installmentFor({ principal, interest_rate, interest_type, term_count: n, frequency });
        if (amt <= safe) { found = { term_count: n, amount: round2(amt) }; break; }
      }
    }
    return { frequency, expected_net_per_period: round2(perPeriodNet), safe_payment: safe, ...(found ?? { term_count: null, amount: null }) };
  });
}
