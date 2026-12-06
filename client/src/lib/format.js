import { calendar, tr, trn } from '../i18n/translate.js';

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isWhole = (v) => Math.abs(v - Math.round(v)) < 0.005;
const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** 1234567.5 -> "12,34,567.5" */
export const money = (n) => { const v = Number(n) || 0; return (isWhole(v) ? inr : inr2).format(v); };
/** "₹12,345" (negative -> "−₹12,345") */
export const rupee = (n, { round = false } = {}) => {
  const v = Number(n) || 0;
  const a = Math.abs(v);
  const s = round ? inr0.format(a) : (isWhole(a) ? inr : inr2).format(a);
  return `${v < 0 ? '−' : ''}₹${s}`;
};
export const signedRupee = (n) => `${Number(n) > 0 ? '+' : ''}${rupee(n)}`;
/** Compact axis labels: 1.2k, 1.5L */
export const compact = (n) => {
  const v = Math.abs(Number(n) || 0); const sign = n < 0 ? '−' : '';
  if (v >= 1e7) return `${sign}${+(v / 1e7).toFixed(1)}Cr`;
  if (v >= 1e5) return `${sign}${+(v / 1e5).toFixed(1)}L`;
  if (v >= 1e3) return `${sign}${+(v / 1e3).toFixed(1)}k`;
  return `${sign}${Math.round(v)}`;
};

const pad = (n) => String(n).padStart(2, '0');
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISO(new Date());
export const parseDate = (s) => {
  if (!s) return null;
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (iso, n) => { const d = parseDate(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
/** days from today until iso (negative when past) */
export const daysUntil = (iso) => (iso ? daysBetween(today(), iso) : null);

export const fmtDate = (iso, { year = false } = {}) => {
  const d = parseDate(iso); if (!d) return '—';
  return `${d.getDate()} ${calendar().months[d.getMonth()]}${year ? ' ' + d.getFullYear() : ''}`;
};
export const fmtDateLong = (iso) => { const d = parseDate(iso); return d ? `${calendar().days[d.getDay()]}, ${d.getDate()} ${calendar().months[d.getMonth()]}` : ''; };
export const dayLabel = (iso) => {
  const n = daysUntil(iso);
  if (n === 0) return tr('day.today');
  if (n === -1) return tr('day.yesterday');
  return fmtDateLong(iso);
};

/** { text, tone } for a due date: "Due in 3 days" / "Overdue by 2 days" */
export function dueInfo(iso) {
  const n = daysUntil(iso);
  if (n == null) return { text: '', tone: 'neutral', days: null };
  if (n < 0) return { text: trn('due.over', -n), tone: 'bad', days: n };
  if (n === 0) return { text: tr('due.today'), tone: 'warn', days: n };
  if (n === 1) return { text: tr('due.tomorrow'), tone: 'warn', days: n };
  return { text: trn('due.in', n), tone: n <= 3 ? 'warn' : 'good', days: n };
}

export const greeting = () => {
  const h = new Date().getHours();
  return tr(h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : 'greet.evening');
};
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('') || '?';
export const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const FREQ_UNIT = { daily: 'day', weekly: 'week', monthly: 'month' };
/** Localised unit / label helpers (use these instead of FREQ_UNIT / cap() for text people read). */
export const unitLabel = (f) => tr(`freq.per${cap(FREQ_UNIT[f] || 'month')}`);
export const freqLabel = (f) => tr(`freq.${f}`);
export const statusLabel = (st) => tr(`st.${st}`);
export const interestLabel = (t) => tr(`int.${t}`);
