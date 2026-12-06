import { affordability } from './forecast.js';
import { round2 } from './schedule.js';

/** Share of past installments (due already) that were not fully paid by their due date. */
async function lateRate(db, userId, today) {
  const row = await db.get(
    `SELECT COUNT(*) AS due, SUM(CASE WHEN i.amount_paid < i.amount_due - 0.005 THEN 1 ELSE 0 END) AS late
     FROM installments i JOIN loans l ON l.id = i.loan_id WHERE l.user_id = ? AND i.due_date < ?`,
    [userId, today]
  );
  return row.due ? (row.late ?? 0) / row.due : 0;
}

/**
 * Transparent weighted risk score 0-100:
 *  50% cash coverage shortfall, 25% income volatility (CV), 25% historical late rate.
 */
export async function riskAssessment(db, userId, today) {
  const aff = await affordability(db, userId, today);
  const late = await lateRate(db, userId, today);
  const volScore = Math.min(1, aff.volatility / 2);
  const items = aff.items.map((it) => {
    const covScore = it.overdue ? 1 : Math.min(1, Math.max(0, (1.5 - it.coverage) / 1.5));
    const score = Math.round(100 * (0.5 * covScore + 0.25 * volScore + 0.25 * late));
    return { ...it, risk_score: score, risk_level: score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low' };
  });
  const top = items.reduce((m, x) => (x.risk_score > m ? x.risk_score : m), 0);
  return {
    overall_score: top,
    overall_level: top >= 60 ? 'high' : top >= 30 ? 'medium' : 'low',
    factors: { volatility: aff.volatility, late_rate: round2(late), avg_daily_net: aff.avg_daily_net },
    has_data: aff.has_data,
    items,
  };
}

export function ruleBasedAdvice(r) {
  if (!r.has_data) return 'Log at least a few days of income and expenses so the system can forecast your repayments.';
  if (!r.items.length) return 'You have no unpaid installments. Good time to build a cash buffer.';
  const worst = r.items.reduce((a, b) => (b.risk_score > a.risk_score ? b : a));
  const parts = [];
  if (worst.risk_level === 'high') {
    parts.push(worst.overdue
      ? 'You have an overdue installment: pay what you can now, even partially, and contact your lender early.'
      : `Your expected cash may fall ${worst.shortfall} short by ${worst.due_date}. Set money aside daily or ask your lender about a longer term.`);
  } else if (worst.risk_level === 'medium') {
    parts.push(`Repayments look tight around ${worst.due_date}. Try to put aside part of each day's sales.`);
  } else {
    parts.push('Your forecast comfortably covers upcoming repayments.');
  }
  if (r.factors.volatility > 1) parts.push('Your income swings a lot day to day; keep a small reserve.');
  if (r.factors.late_rate > 0.2) parts.push('Several past installments were paid late; consider a schedule with smaller instalments.');
  return parts.join(' ');
}

/** Claude-generated advice when ANTHROPIC_API_KEY is set; falls back to rules on any failure. */
export async function aiAdvice(r, fetchImpl = fetch) {
  const fallback = ruleBasedAdvice(r);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return { advice: fallback, source: 'rules' };
  try {
    const summary = {
      overall_risk: r.overall_level, score: r.overall_score, factors: r.factors,
      upcoming: r.items.slice(0, 5).map((i) => ({ due: i.due_date, remaining: i.remaining, expected_cash: i.expected_cash, risk: i.risk_level })),
    };
    const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5',
        max_tokens: 300,
        system: 'You advise small street vendors on loan repayment. Reply in 2-3 short, plain, friendly sentences with concrete actions. No jargon.',
        messages: [{ role: 'user', content: `Repayment risk data: ${JSON.stringify(summary)}` }],
      }),
    });
    if (!res.ok) throw new Error('api ' + res.status);
    const data = await res.json();
    const text = data.content?.find((c) => c.type === 'text')?.text?.trim();
    return text ? { advice: text, source: 'claude' } : { advice: fallback, source: 'rules' };
  } catch {
    return { advice: fallback, source: 'rules' };
  }
}
