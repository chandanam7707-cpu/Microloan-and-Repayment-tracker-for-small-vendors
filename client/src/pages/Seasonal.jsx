import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarRange, CloudRain, Flame, Info, PiggyBank, Snowflake, Sparkles, Sun, TrendingDown, TrendingUp, Wallet, GraduationCap } from 'lucide-react';
import { useApi } from '../hooks/useApi.js';
import { useT } from '../i18n/LangContext.jsx';
import { calendar } from '../i18n/translate.js';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { PageSkeleton, Skeleton } from '../components/ui/Skeleton.jsx';
import { fmtDate, rupee, today } from '../lib/format.js';
import { fundingFor, reserveMax, reservePlan, upcomingSeasons, weekdayPattern } from '../lib/modules.js';

const ICON = { sankranti: Flame, winter: Snowflake, summer: Sun, school: GraduationCap, monsoon: CloudRain, ganesh: Flame, dasara: Sparkles };
const EFFECT = { up: { key: 'sz.busier', tone: 'good', icon: TrendingUp }, down: { key: 'sz.slower', tone: 'warn', icon: TrendingDown }, mixed: { key: 'sz.mixed', tone: 'neutral', icon: Sun } };

function Alerts({ projection }) {
  const { t, tn } = useT();
  const now = new Date().getMonth();
  const list = useMemo(() => upcomingSeasons(now, 4), [now]);
  const wk = useMemo(() => weekdayPattern(projection), [projection]);
  const cal = calendar();
  const range = (m) => (m.length === 1 ? cal.months[m[0]] : t('sz.range', { a: cal.months[m[0]], b: cal.months[m[m.length - 1]] }));

  return (
    <Card>
      <CardHead icon={CalendarRange} title={t('sz.alertsTitle')} sub={t('sz.alertsSub')} />
      <ul className="alert-list">
        {wk && (
          <li className="alert-item now" data-testid="weekday-alert">
            <span className="alert-ic"><Wallet size={20} aria-hidden="true" /></span>
            <div className="alert-body">
              <h4>{t('sz.rhythm')} <Badge tone="brand">{t('sz.fromLog')}</Badge></h4>
              <p>{t('sz.rhythmText', { best: cal.days[wk.best.d], bestAmt: rupee(wk.best.v, { round: true }), worst: cal.days[wk.worst.d], worstAmt: rupee(wk.worst.v, { round: true }) })}</p>
              <p className="alert-do">{t('sz.rhythmDo', { best: cal.days[wk.best.d], worst: cal.days[wk.worst.d] })}</p>
            </div>
          </li>
        )}
        {list.map((s) => {
          const E = EFFECT[s.effect]; const Ic = ICON[s.id] || CalendarRange;
          return (
            <li key={s.id} className={`alert-item${s.away === 0 ? ' now' : ''}`} data-season={s.id}>
              <span className="alert-ic"><Ic size={20} aria-hidden="true" /></span>
              <div className="alert-body">
                <h4>{t(`sz.s.${s.id}.t`)}<Badge tone={E.tone} icon={E.icon}>{t(E.key)}</Badge>{s.away === 0 && <Badge tone="brand" dot>{t('sz.now')}</Badge>}</h4>
                <span className="alert-when">{range(s.months)}{s.away > 0 ? ` · ${tn('sz.startsIn', s.away)}` : ''}</span>
                <p>{t(`sz.s.${s.id}.n`)}</p>
                <p className="alert-do">{t(`sz.s.${s.id}.a`)}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Reserve({ items, avg }) {
  const { t, tn } = useT();
  const { due, payNow, payNowTotal, recommended: rec } = useMemo(() => reservePlan(items, today()), [items]);
  const max = reserveMax(rec, avg);
  const [pick, setPick] = useState(null);
  const daily = pick ?? rec;
  const share = avg > 0 ? Math.round((rec / avg) * 100) : null;

  return (
    <Card>
      <CardHead icon={PiggyBank} title={t('sz.resTitle')} sub={t('sz.resSub')} />
      {payNow.length === 0 && due.length === 0 ? (
        <EmptyState compact art="loans" title={t('sz.resEmptyT')} text={t('sz.resEmptyX')} />
      ) : (
        <>
          {payNow.length > 0 && (
            <div className="paynow" role="group" aria-label={t('sz.payNowTitle')} data-testid="pay-now">
              <div className="reserve-top"><strong>{t('sz.payNowTitle')}</strong><b className="tnum">{rupee(payNowTotal)}</b></div>
              <p className="paynow-sub">{t('sz.payNowSub')}</p>
              <ul>
                {payNow.map((i) => (
                  <li key={i.installment_id}><span><strong>{i.lender}</strong><small>{i.overdue ? t('sz.overdueNote') : t('sz.dueToday')}</small></span><b className="tnum">{rupee(i.remaining)}</b></li>
                ))}
              </ul>
            </div>
          )}
          {due.length === 0 ? (
            <p className="mod-note"><Info size={18} aria-hidden="true" /><span>{t('sz.noUpcoming')}</span></p>
          ) : (
            <>
              <div className="reserve-big">
                <strong className="tnum" data-testid="recommended">{rupee(rec, { round: true })} <small style={{ fontSize: '1rem', fontWeight: 700 }}>{t('sz.perDay')}</small></strong>
                <span>{share != null ? t('sz.shareOf', { pct: share, avg: rupee(avg, { round: true }) }) : t('sz.noIncome')}</span>
              </div>
              <div className="field">
                <label className="field-label slider-label" htmlFor="reserve">{t('sz.tryDiff')} <b className="tnum">{rupee(daily, { round: true })}</b></label>
                <input id="reserve" type="range" className="slider" min="0" max={max} step="10" value={daily} onChange={(e) => setPick(Number(e.target.value))} style={{ '--p': `${(daily / max) * 100}%` }} aria-valuetext={t('sz.ariaPerDay', { amt: daily })} />
                <div className="slider-scale"><span>₹0</span><span>{t('sz.recommended', { amt: rupee(rec, { round: true }) })}</span><span>{rupee(max, { round: true })}</span></div>
              </div>
              <ul className="reserve-list">
                {due.slice(0, 5).map((i) => {
                  const f = fundingFor(i, daily);
                  return (
                    <li key={i.installment_id} className="reserve-row">
                      <div className="reserve-top"><span><strong>{i.lender}</strong><small>{tn('sz.dueIn', i.days, { date: fmtDate(i.due_date) })}</small></span><b className="tnum">{rupee(i.remaining)}</b></div>
                      <div className={`reserve-bar${f.covered ? '' : ' short'}`} role="img" aria-label={t('sz.ariaCover', { pct: Math.round(f.pct) })}><motion.i initial={{ width: 0 }} animate={{ width: `${f.pct}%` }} transition={{ duration: 0.5 }} /></div>
                      <div className="reserve-foot"><span className="tnum">{t('sz.reserveBy', { saved: rupee(f.saved, { round: true }), need: rupee(f.need, { round: true }) })}</span>{f.covered ? <Badge tone="good">{t('sz.covered')}</Badge> : <Badge tone="warn">{t('sz.short', { amt: rupee(f.gap, { round: true }) })}</Badge>}</div>
                    </li>
                  );
                })}
              </ul>
              <div style={{ marginTop: 12 }}><Button variant="soft" size="sm" onClick={() => setPick(null)} disabled={pick === null}>{t('sz.reset')}</Button></div>
            </>
          )}
        </>
      )}
    </Card>
  );
}

export default function Seasonal() {
  const { t } = useT();
  const { data, error, loading, reload } = useApi('/planner/forecast');
  if (loading && !data) return <PageSkeleton><Skeleton w="55%" h={30} /><Skeleton h={140} r={20} className="mt" /><Skeleton h={260} r={20} className="mt" /></PageSkeleton>;

  return (
    <Stagger className="page mod-blue">
      <Rise className="page-head"><div><h1 className="page-title">{t('sz.title')}</h1><p className="page-sub">{t('sz.sub')}</p></div></Rise>
      <Rise>
        <div className="mod-hero"><h2>{t('sz.heroTitle')}</h2><p>{t('sz.heroText')}</p></div>
      </Rise>
      <Rise><p className="mod-note"><Info size={18} aria-hidden="true" /><span>{t('sz.note')}</span></p></Rise>

      {error && !data ? (
        <Rise><EmptyState art="search" title={t('sz.loadErr')} text={error.message} action={<Button onClick={reload}>{t('common.tryAgain')}</Button>} /></Rise>
      ) : (
        <div className="mod-grid">
          <Rise className="mod-col"><Reserve items={data?.items} avg={data?.avg_daily_net} /></Rise>
          <Rise className="mod-col"><Alerts projection={data?.projection} /></Rise>
        </div>
      )}
    </Stagger>
  );
}
