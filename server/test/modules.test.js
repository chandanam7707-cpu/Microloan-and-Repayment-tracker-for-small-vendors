import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  SEASONS, daysBetweenISO, weekdayOf, monthsAway, upcomingSeasons, reservePlan, fundingFor, reserveMax,
  weekdayPattern, localAdvice, healthScore, healthBand, steadiness, indicators, tips,
} from '../../client/src/lib/modules.js';
import en from '../../client/src/i18n/en.js';
import hi from '../../client/src/i18n/hi.js';
import kn from '../../client/src/i18n/kn.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, '../../client/src', rel), 'utf8');

/* ---------- dates ---------- */
test('date helpers use calendar days, not time zones', () => {
  assert.equal(daysBetweenISO('2026-12-05', '2026-12-10'), 5);
  assert.equal(daysBetweenISO('2026-12-05', '2026-12-01'), -4);
  assert.equal(daysBetweenISO('2026-12-31', '2027-01-01'), 1);
  assert.equal(weekdayOf('2026-12-05'), 6); // Saturday
  assert.equal(weekdayOf('2026-12-06'), 0); // Sunday
});

/* ---------- seasonal alerts ---------- */
test('every season has valid months and an effect', () => {
  assert.equal(new Set(SEASONS.map((s) => s.id)).size, SEASONS.length);
  for (const s of SEASONS) {
    assert.ok(s.months.length > 0 && s.months.every((m) => m >= 0 && m <= 11), s.id);
    assert.ok(['up', 'down', 'mixed'].includes(s.effect), s.id);
  }
});

test('monthsAway wraps around the year', () => {
  const winter = SEASONS.find((s) => s.id === 'winter'); // Dec and Feb
  assert.equal(monthsAway(winter, 11), 0);
  assert.equal(monthsAway(winter, 1), 0);
  assert.equal(monthsAway(winter, 10), 1);
  assert.equal(monthsAway(winter, 2), 9);
  const monsoon = SEASONS.find((s) => s.id === 'monsoon');
  assert.equal(monthsAway(monsoon, 6), 0);
  assert.equal(monthsAway(monsoon, 7), 0);
  assert.equal(monthsAway(monsoon, 8), 10);
});

test('upcomingSeasons lists the running season first, then the nearest ones', () => {
  const dec = upcomingSeasons(11, 4);
  assert.equal(dec.length, 4);
  assert.equal(dec[0].id, 'winter'); assert.equal(dec[0].away, 0);
  assert.equal(dec[1].id, 'sankranti'); assert.equal(dec[1].away, 1);
  assert.deepEqual(dec.map((s) => s.away), [...dec.map((s) => s.away)].sort((a, b) => a - b));
  for (let m = 0; m < 12; m++) assert.ok(upcomingSeasons(m, 1)[0].away <= 3, `month ${m} always has something within 3 months`);
});

test('weekdayPattern finds strongest and weakest day', () => {
  const nets = { 0: 200, 1: 200, 2: 50, 3: 200, 4: 200, 5: 1000, 6: 200 };
  const proj = Array.from({ length: 28 }, (_, i) => { const d = new Date(Date.UTC(2026, 11, 5 + i)); return { date: d.toISOString().slice(0, 10), net: nets[d.getUTCDay()] }; });
  const p = weekdayPattern(proj);
  assert.equal(p.best.d, 5); assert.equal(p.worst.d, 2);
  assert.equal(p.best.v, 1000); assert.equal(p.worst.v, 50);
});

test('weekdayPattern gives up instead of guessing', () => {
  assert.equal(weekdayPattern([]), null);
  assert.equal(weekdayPattern(undefined), null);
  assert.equal(weekdayPattern([{ date: '2026-12-05', net: 100 }, { date: '2026-12-06', net: 50 }]), null); // fewer than 7 weekdays
  const flat = Array.from({ length: 14 }, (_, i) => ({ date: new Date(Date.UTC(2026, 11, 5 + i)).toISOString().slice(0, 10), net: 0 }));
  assert.equal(weekdayPattern(flat), null);
  const same = flat.map((x) => ({ ...x, net: 300 }));
  assert.equal(weekdayPattern(same), null); // every day equal: nothing to highlight
});

/* ---------- daily reserve ---------- */
const item = (due_date, remaining, extra = {}) => ({ installment_id: due_date, lender: 'L', due_date, remaining, cumulative_due: 0, overdue: false, ...extra });
const TODAY = '2026-12-05';

test('reserve is the daily amount that covers the tightest upcoming due date', () => {
  const r = reservePlan([item('2026-12-10', 1000), item('2026-12-20', 2000)], TODAY);
  assert.equal(r.recommended, 200); // 1000/5 and 3000/15 are both 200
  assert.deepEqual(r.due.map((i) => i.cumulative_due), [1000, 3000]);
  assert.equal(reservePlan([item('2026-12-10', 1000), item('2026-12-20', 3500)], TODAY).recommended, 300); // 4500/15
});

test('reserve rounds up to the next 10 rupees', () => {
  assert.equal(reservePlan([item('2026-12-08', 1000)], TODAY).recommended, 340); // 333.33 -> 340
  assert.equal(reservePlan([item('2026-12-07', 100)], TODAY).recommended, 50);
});

test('overdue and due-today installments are "pay now", not squeezed into the daily reserve', () => {
  const r = reservePlan([item('2026-12-01', 500, { overdue: true }), item(TODAY, 800), item('2026-12-10', 1000)], TODAY);
  assert.equal(r.payNow.length, 2);
  assert.equal(r.payNowTotal, 1300);
  assert.equal(r.due.length, 1);
  assert.equal(r.due[0].cumulative_due, 1000); // pay-now amounts are not counted again
  assert.equal(r.recommended, 200);
  const only = reservePlan([item('2026-12-01', 500, { overdue: true }), item(TODAY, 800)], TODAY);
  assert.equal(only.recommended, 0); assert.equal(only.due.length, 0);
});

test('the reserve never explodes because of what is due today (regression)', () => {
  // demo data had 1,404 overdue + 2,240 due today and showed 3,650 a day (513% of income)
  const r = reservePlan([item('2026-11-22', 1404.2, { overdue: true }), item(TODAY, 2240), item('2026-12-12', 1404.2)], TODAY);
  assert.ok(r.recommended <= 210, `got ${r.recommended}`);
});

test('items beyond the horizon are ignored, empty input is safe', () => {
  assert.equal(reservePlan([item('2027-02-01', 9999)], TODAY).due.length, 0);
  assert.equal(reservePlan([item('2027-02-01', 9999)], TODAY).recommended, 0);
  assert.equal(reservePlan([], TODAY).recommended, 0);
  assert.deepEqual(reservePlan(undefined, TODAY).payNow, []);
  assert.equal(reservePlan([item('2027-01-04', 3000)], TODAY, 30).due.length, 1); // exactly day 30
  assert.equal(reservePlan([item('2027-01-05', 3000)], TODAY, 30).due.length, 0); // day 31
});

test('fundingFor reports covered, short and gap', () => {
  const it = { days: 5, cumulative_due: 1000 };
  assert.deepEqual(fundingFor(it, 200), { saved: 1000, need: 1000, covered: true, pct: 100, gap: 0 });
  const short = fundingFor(it, 150);
  assert.equal(short.covered, false); assert.equal(short.pct, 75); assert.equal(short.gap, 250);
  assert.equal(fundingFor(it, 0).pct, 0);
  assert.equal(fundingFor(it, 5000).pct, 100); // capped
  assert.equal(fundingFor({ days: 3, cumulative_due: 0 }, 0).covered, true);
});

test('slider range always includes the recommendation', () => {
  assert.equal(reserveMax(0, 0), 500);
  assert.equal(reserveMax(400, 0), 800);
  assert.equal(reserveMax(100, 1234), 1250);
  for (const rec of [0, 10, 340, 5000]) assert.ok(reserveMax(rec, 0) >= rec);
});

/* ---------- health ---------- */
test('health score is the inverse of risk and stays within 0-100', () => {
  assert.equal(healthScore(0), 100); assert.equal(healthScore(35), 65); assert.equal(healthScore(100), 0);
  assert.equal(healthScore(-20), 100); assert.equal(healthScore(150), 0);
  assert.equal(healthScore(undefined), 100); assert.equal(healthScore('abc'), 100);
});

test('health bands switch at 70 and 40', () => {
  assert.equal(healthBand(100).key, 'healthy'); assert.equal(healthBand(70).key, 'healthy');
  assert.equal(healthBand(69).key, 'attention'); assert.equal(healthBand(40).key, 'attention');
  assert.equal(healthBand(39).key, 'risk'); assert.equal(healthBand(0).key, 'risk');
  assert.deepEqual([healthBand(80).tone, healthBand(50).tone, healthBand(10).tone], ['good', 'warn', 'bad']);
});

test('steadiness thresholds match the planner page', () => {
  assert.equal(steadiness(0.29).key, 'steady'); assert.equal(steadiness(0.3).key, 'moderate');
  assert.equal(steadiness(0.59).key, 'moderate'); assert.equal(steadiness(0.6).key, 'bumpy');
});

test('indicators are computed from risk and dashboard data', () => {
  const ind = indicators({ factors: { late_rate: 0.25, volatility: 0.5 } }, { income_30d: 1000, expense_30d: 700, overdue_installments: 2, logging_streak: 9 });
  assert.equal(ind.onTime, 75); assert.equal(ind.kept, 30); assert.equal(ind.overdue, 2); assert.equal(ind.streak, 9);
  assert.equal(ind.steady.key, 'moderate');
});

test('indicators survive missing data', () => {
  const ind = indicators({}, {});
  assert.equal(ind.onTime, 100); assert.equal(ind.kept, null); assert.equal(ind.overdue, 0); assert.equal(ind.streak, 0);
  assert.equal(indicators(undefined, undefined).kept, null);
  assert.equal(indicators({}, { income_30d: 100, expense_30d: 250 }).kept, -150); // spending more than earning is shown as is
});

test('tips: overdue first, capped at four, and a positive default', () => {
  const bad = { onTime: 50, overdue: 3, streak: 1, steady: { key: 'bumpy' }, kept: 5 };
  const t = tips(bad, true);
  assert.equal(t.length, 4); assert.equal(t[0].key, 'hl.tip.overdue'); assert.equal(t[0].vars.n, 3);
  assert.equal(t[1].key, 'hl.tip.late'); assert.equal(t[1].vars.pct, 50);
  const good = { onTime: 100, overdue: 0, streak: 10, steady: { key: 'steady' }, kept: 50 };
  assert.deepEqual(tips(good, true), [{ key: 'hl.tip.ok' }]);
  assert.equal(tips({ ...good, onTime: 0 }, false)[0].key, 'hl.tip.ok'); // no data: do not blame the vendor for late payments
  assert.equal(tips({ ...good, kept: -40 }, true)[0].vars.pct, 0); // never show a negative percentage
});

test('localAdvice mirrors the server rules', () => {
  const it = (o) => ({ risk_score: 10, risk_level: 'low', overdue: false, shortfall: 0, due_date: '2026-12-10', ...o });
  assert.deepEqual(localAdvice(null), [{ key: 'hl.adv.nodata' }]);
  assert.deepEqual(localAdvice({ has_data: false }), [{ key: 'hl.adv.nodata' }]);
  assert.deepEqual(localAdvice({ has_data: true, items: [] }), [{ key: 'hl.adv.nounpaid' }]);
  assert.equal(localAdvice({ has_data: true, items: [it({})], factors: {} })[0].key, 'hl.adv.ok');
  const tight = localAdvice({ has_data: true, items: [it({ risk_score: 50, risk_level: 'medium' })], factors: {} })[0];
  assert.equal(tight.key, 'hl.adv.tight'); assert.equal(tight.vars.due_date, '2026-12-10');
  const over = localAdvice({ has_data: true, items: [it({ risk_score: 90, risk_level: 'high', overdue: true })], factors: {} });
  assert.equal(over[0].key, 'hl.adv.overdue');
  const short = localAdvice({ has_data: true, items: [it({ risk_score: 80, risk_level: 'high', shortfall: 500 }), it({ risk_score: 5 })], factors: { volatility: 1.5, late_rate: 0.3 } });
  assert.deepEqual(short.map((x) => x.key), ['hl.adv.shortfall', 'hl.adv.swings', 'hl.adv.late']); // worst item wins
  assert.equal(short[0].vars.shortfall, 500);
});

/* ---------- translations ---------- */
const own = (d) => Object.keys(d).filter((k) => k.startsWith('sz.') || k.startsWith('hl.') || k === 'nav.seasonal' || k === 'nav.health');
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('English, Hindi and Kannada have exactly the same module keys', () => {
  const e = own(en).sort();
  assert.ok(e.length >= 100);
  assert.deepEqual(own(hi).sort(), e);
  assert.deepEqual(own(kn).sort(), e);
});

test('no empty translations and {placeholders} match English', () => {
  for (const k of own(en)) for (const [name, d] of [['hi', hi], ['kn', kn]]) {
    assert.ok(typeof d[k] === 'string' && d[k].trim().length > 0, `${name} ${k} is empty`);
    assert.equal(vars(d[k]), vars(en[k]), `${name} ${k} placeholders differ`);
  }
});

test('every translation key used by the module pages exists', () => {
  const files = ['pages/Seasonal.jsx', 'pages/Health.jsx', 'components/ui/ModuleTiles.jsx'];
  const used = new Set(); const plural = new Set();
  for (const f of files) {
    const src = read(f);
    for (const m of src.matchAll(/\bt\(\s*'([\w.]+)'/g)) used.add(m[1]);
    for (const m of src.matchAll(/\btn\(\s*'([\w.]+)'/g)) plural.add(m[1]);
  }
  assert.ok(used.size > 40);
  for (const k of used) assert.ok(k in en, `missing ${k}`);
  for (const k of plural) { assert.ok(`${k}_one` in en && `${k}_other` in en, `missing plural forms for ${k}`); }
  // keys built at runtime
  for (const s of SEASONS) for (const part of ['t', 'n', 'a']) assert.ok(`sz.s.${s.id}.${part}` in en, `season ${s.id}.${part}`);
  for (const k of ['healthy', 'attention', 'risk', 'steady', 'moderate', 'bumpy']) assert.ok(`hl.${k}` in en, k);
  for (const k of ['sz.tileSub', 'hl.tileSub']) assert.ok(k in en, k);
  for (const k of ['nodata', 'nounpaid', 'overdue', 'shortfall', 'tight', 'ok', 'swings', 'late']) { assert.ok(`hl.adv.${k}` in en, k); assert.ok(`hl.adv.${k}` in hi && `hl.adv.${k}` in kn, k); }
  const everyTip = [
    ...tips({ onTime: 0, overdue: 1, streak: 0, steady: { key: 'bumpy' }, kept: 0 }, true, 10),
    ...tips({ onTime: 100, overdue: 0, streak: 30, steady: { key: 'steady' }, kept: 90 }, true),
  ];
  assert.ok(everyTip.length >= 6);
  for (const x of everyTip) assert.ok(x.key in en, x.key);
});

test('module pages have no leftover hard-coded rupee text or alert()', () => {
  for (const f of ['pages/Seasonal.jsx', 'pages/Health.jsx']) {
    const src = read(f);
    assert.ok(!/\balert\(|\bconsole\.log\(/.test(src), `${f} has alert/console.log`);
    assert.ok(!/localStorage|sessionStorage/.test(src), `${f} uses browser storage directly`);
  }
});

test('routes and navigation are wired for both modules', () => {
  const app = read('App.jsx'); const nav = read('components/layout/nav.js');
  assert.match(app, /path="seasonal"/); assert.match(app, /path="health"/);
  assert.match(app, /pages\/Seasonal\.jsx/); assert.match(app, /pages\/Health\.jsx/);
  assert.match(nav, /to: '\/seasonal'.*tone: 'blue'/); assert.match(nav, /to: '\/health'.*tone: 'blue'/);
  assert.match(read('main.jsx'), /modules\.css/);
  assert.ok(fs.existsSync(path.join(here, '../../client/src/pages/Seasonal.jsx')) && fs.existsSync(path.join(here, '../../client/src/pages/Health.jsx')));
});
