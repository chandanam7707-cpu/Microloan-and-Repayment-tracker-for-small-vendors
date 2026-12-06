/* Pure logic for the two blue modules. No React, no network: unit-tested in server/test/modules.test.js. */

const DAY_MS = 86400000;
const utc = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const daysBetweenISO = (a, b) => Math.round((utc(b) - utc(a)) / DAY_MS);
export const weekdayOf = (iso) => new Date(utc(iso)).getUTCDay();

/** Seasons by month (0 = Jan). Text lives in i18n under sz.s.<id>.t / .n / .a */
export const SEASONS = [
  { id: 'sankranti', months: [0], effect: 'up' },
  { id: 'winter', months: [11, 1], effect: 'up' },
  { id: 'summer', months: [2, 3, 4], effect: 'mixed' },
  { id: 'school', months: [5], effect: 'up' },
  { id: 'monsoon', months: [6, 7], effect: 'down' },
  { id: 'ganesh', months: [8], effect: 'up' },
  { id: 'dasara', months: [9, 10], effect: 'up' },
];

/** Whole months until a season starts; 0 when it is running in `nowMonth`. */
export function monthsAway(season, nowMonth) {
  if (season.months.includes(nowMonth)) return 0;
  return Math.min(...season.months.map((m) => (m - nowMonth + 12) % 12));
}

/** The `limit` seasons nearest in time (running now first). */
export function upcomingSeasons(nowMonth, limit = 4) {
  return SEASONS.map((s) => ({ ...s, away: monthsAway(s, nowMonth) })).sort((a, b) => a.away - b.away || a.months[0] - b.months[0]).slice(0, limit);
}

/**
 * Splits unpaid installments (GET /planner/forecast items) into:
 *  - payNow: overdue or due today. A daily reserve cannot help with these, so they are shown separately.
 *  - due: installments due in 1..horizon days, each with `days` and a `cumulative_due` that counts only these upcoming ones.
 * `recommended` is the daily amount that keeps every upcoming due date covered.
 */
export function reservePlan(items = [], today, horizon = 30) {
  const all = items.map((i) => ({ ...i, days: daysBetweenISO(today, i.due_date) })).sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0));
  const isNow = (i) => i.overdue || i.days <= 0;
  const payNow = all.filter(isNow);
  let run = 0;
  const due = all.filter((i) => !isNow(i) && i.days <= horizon).map((i) => { run += Number(i.remaining) || 0; return { ...i, cumulative_due: run }; });
  const raw = due.reduce((m, i) => Math.max(m, i.cumulative_due / i.days), 0);
  return { due, payNow, payNowTotal: payNow.reduce((s, i) => s + (Number(i.remaining) || 0), 0), recommended: Math.ceil(raw / 10) * 10 };
}

/** Funding status of one due item if `daily` is set aside every day. */
export function fundingFor(item, daily) {
  const saved = daily * item.days;
  const need = item.cumulative_due;
  return { saved, need, covered: saved >= need - 0.5, pct: need > 0 ? Math.min(100, (saved / need) * 100) : 100, gap: Math.max(0, need - saved) };
}

/** Slider upper bound: at least 500, twice the recommendation, or the average daily net. */
export function reserveMax(recommended, avgDailyNet) {
  return Math.max(500, Math.ceil((recommended * 2) / 50) * 50, Math.ceil((avgDailyNet || 0) / 50) * 50);
}

/** Best and weakest weekday (0 = Sun) in a projection [{date, net}], or null if it cannot tell. */
export function weekdayPattern(projection = []) {
  const b = Array.from({ length: 7 }, () => ({ s: 0, n: 0 }));
  projection.forEach((p) => { const d = weekdayOf(p.date); b[d].s += p.net; b[d].n += 1; });
  const avg = b.map((x, d) => ({ d, v: x.n ? x.s / x.n : null })).filter((x) => x.v != null);
  if (avg.length < 7 || avg.every((x) => x.v === 0)) return null;
  const best = avg.reduce((a, c) => (c.v > a.v ? c : a));
  const worst = avg.reduce((a, c) => (c.v < a.v ? c : a));
  return best.d === worst.d ? null : { best, worst };
}

/** Health score is the inverse of the planner's risk score. */
export const healthScore = (riskScore) => Math.max(0, Math.min(100, 100 - (Number(riskScore) || 0)));
export const healthBand = (s) => (s >= 70 ? { key: 'healthy', tone: 'good' } : s >= 40 ? { key: 'attention', tone: 'warn' } : { key: 'risk', tone: 'bad' });
export const steadiness = (vol) => (vol < 0.3 ? { key: 'steady', tone: 'good' } : vol < 0.6 ? { key: 'moderate', tone: 'warn' } : { key: 'bumpy', tone: 'bad' });

/** Indicators from GET /planner/risk and GET /dashboard. */
export function indicators(risk, dash) {
  const f = risk?.factors || {};
  const income = Number(dash?.income_30d) || 0;
  const spend = Number(dash?.expense_30d) || 0;
  return {
    onTime: Math.round((1 - (Number(f.late_rate) || 0)) * 100),
    overdue: Number(dash?.overdue_installments) || 0,
    streak: Number(dash?.logging_streak) || 0,
    steady: steadiness(Number(f.volatility) || 0),
    kept: income > 0 ? Math.round(((income - spend) / income) * 100) : null,
  };
}

/** Assistant tips as [{key, vars}] (translated where rendered). At most `limit`. */
export function tips(ind, hasData, limit = 4) {
  const out = [];
  if (ind.overdue > 0) out.push({ key: 'hl.tip.overdue', vars: { n: ind.overdue } });
  if (hasData && ind.onTime < 90) out.push({ key: 'hl.tip.late', vars: { pct: 100 - ind.onTime } });
  if (ind.streak < 7) out.push({ key: 'hl.tip.log' });
  if (ind.kept != null && ind.kept < 20) out.push({ key: 'hl.tip.keep', vars: { pct: Math.max(0, ind.kept) } });
  if (hasData && ind.steady.key === 'bumpy') out.push({ key: 'hl.tip.bumpy' });
  if (out.length === 0) out.push({ key: 'hl.tip.ok' });
  return out.slice(0, limit);
}

/**
 * Same rules as the server's ruleBasedAdvice, but returns translation keys so the card follows the chosen language.
 * `risk` is the GET /planner/risk response. Returns [{key, vars?}] where vars = {shortfall, due_date}.
 */
export function localAdvice(risk) {
  if (!risk || risk.has_data === false) return [{ key: 'hl.adv.nodata' }];
  const items = risk.items || [];
  if (!items.length) return [{ key: 'hl.adv.nounpaid' }];
  const worst = items.reduce((a, b) => (b.risk_score > a.risk_score ? b : a));
  const vars = { shortfall: worst.shortfall, due_date: worst.due_date };
  const out = [];
  if (worst.risk_level === 'high') out.push(worst.overdue ? { key: 'hl.adv.overdue' } : { key: 'hl.adv.shortfall', vars });
  else if (worst.risk_level === 'medium') out.push({ key: 'hl.adv.tight', vars });
  else out.push({ key: 'hl.adv.ok' });
  const f = risk.factors || {};
  if (f.volatility > 1) out.push({ key: 'hl.adv.swings' });
  if (f.late_rate > 0.2) out.push({ key: 'hl.adv.late' });
  return out;
}
