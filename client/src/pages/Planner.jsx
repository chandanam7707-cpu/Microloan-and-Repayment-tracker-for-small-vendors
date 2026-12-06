import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, Bot, CalendarClock, Percent, Sparkles, Wand2, Wallet } from 'lucide-react';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import CountUp from '../components/ui/CountUp.jsx';
import { AmountInput, Field, Input } from '../components/ui/Field.jsx';
import { PageSkeleton, Skeleton } from '../components/ui/Skeleton.jsx';
import { FREQ_UNIT, cap, fmtDate, plural, rupee, signedRupee } from '../lib/format.js';

const LEVEL = { low: { label: 'Low risk', tone: 'good' }, medium: { label: 'Medium risk', tone: 'warn' }, high: { label: 'High risk', tone: 'bad' } };

function Gauge({ score = 0, level = 'low' }) {
  const v = Math.max(0, Math.min(100, Number(score) || 0));
  const arc = 'M 24 120 A 86 86 0 0 1 196 120';
  return (
    <div className={`gauge gauge-${level}`} role="img" aria-label={`Risk score ${Math.round(v)} out of 100, ${LEVEL[level]?.label || level}`}>
      <svg viewBox="0 0 220 138" aria-hidden="true">
        <defs>
          <linearGradient id="gauge-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--good)" /><stop offset="50%" stopColor="var(--warn)" /><stop offset="100%" stopColor="var(--bad)" />
          </linearGradient>
        </defs>
        <path d={arc} fill="none" stroke="url(#gauge-grad)" strokeWidth="16" strokeLinecap="round" opacity="0.2" />
        <motion.path d={arc} fill="none" stroke="var(--gauge-color)" strokeWidth="16" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.015, v / 100) }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1], delay: 0.2 }} />
        {[0, 25, 50, 75, 100].map((t) => {
          const a = Math.PI * (1 - t / 100);
          return <line key={t} x1={110 + 70 * Math.cos(a)} y1={120 - 70 * Math.sin(a)} x2={110 + 76 * Math.cos(a)} y2={120 - 76 * Math.sin(a)} stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />;
        })}
        <motion.g initial={{ rotate: -90 }} animate={{ rotate: -90 + v * 1.8 }} transition={{ duration: 1.3, ease: [0.22, 1, 0.36, 1], delay: 0.2 }} style={{ transformOrigin: '110px 120px' }}>
          <line x1="110" y1="120" x2="110" y2="52" stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="110" cy="120" r="7" fill="var(--ink)" /><circle cx="110" cy="120" r="2.6" fill="var(--surface)" />
        </motion.g>
      </svg>
      <div className="gauge-labels"><span>Low</span><span>High</span></div>
      <div className="gauge-read"><strong className="tnum"><CountUp value={v} format={(x) => Math.round(x)} duration={1300} /></strong><span>{LEVEL[level]?.label || level}</span></div>
    </div>
  );
}

function volLabel(v) { return v < 0.3 ? 'Steady' : v < 0.6 ? 'Moderate' : 'Bumpy'; }

function Coverage({ item }) {
  const cov = Number(item.coverage) || 0;
  const pct = Math.min(100, (Math.min(cov, 2) / 2) * 100);
  const tone = item.risk_level === 'high' ? 'bad' : item.risk_level === 'medium' ? 'warn' : 'good';
  return (
    <li className="cov-row">
      <div className="cov-top">
        <span className="cov-who"><strong>{item.lender}</strong><small>Due {fmtDate(item.due_date)}</small></span>
        <span className="cov-amt tnum">{rupee(item.remaining)}</span>
      </div>
      <div className={`cov-bar tone-${tone}`} role="img" aria-label={`Expected cash covers ${Math.round(cov * 100)} percent`}>
        <motion.i initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }} />
        <span className="cov-mark" style={{ left: '50%' }} />
      </div>
      <div className="cov-foot">
        <span className="tnum">{Math.round(cov * 100)}% covered</span>
        <span className="cov-badges">
          {item.overdue && <Badge tone="bad" icon={AlertTriangle}>Overdue</Badge>}
          {item.shortfall > 0 ? <Badge tone={tone}>Short {rupee(item.shortfall, { round: true })}</Badge> : <Badge tone="good">Covered</Badge>}
        </span>
      </div>
    </li>
  );
}

function Suggest() {
  const [f, setF] = useState({ principal: '10000', interest_rate: '10', interest_type: 'flat', share: 35 });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ran = useRef(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));

  const run = useCallback(async (form) => {
    const principal = Number(form.principal);
    if (!(principal > 0)) { setErr('Enter how much you want to borrow'); return; }
    setBusy(true); setErr('');
    try {
      const r = await api('/planner/suggest', { method: 'POST', body: { principal, interest_rate: Number(form.interest_rate) || 0, interest_type: form.interest_type, share: Number(form.share) / 100 } });
      setRes(r.options || []); ran.current = true;
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }, []);

  const dShare = useDebounced(f.share, 450);
  useEffect(() => { if (ran.current) run(f); /* re-run when the slider settles */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dShare]);

  return (
    <Card className="suggest">
      <CardHead icon={Wand2} title="Suggest a safe schedule" sub="Sized to what you can really afford" />
      <form className="form" onSubmit={(e) => { e.preventDefault(); run(f); }}>
        <div className="amount-block"><span className="field-label">How much do you want to borrow?</span><AmountInput value={f.principal} onChange={(v) => setF((s) => ({ ...s, principal: v }))} aria-label="Loan amount" /></div>
        <div className="form-row">
          <Field label="Interest %">{(id) => <Input id={id} icon={Percent} type="number" inputMode="decimal" min="0" step="any" value={f.interest_rate} onChange={set('interest_rate')} />}</Field>
          <div className="field"><span className="field-label">Interest type</span><Segmented size="sm" label="Interest type" value={f.interest_type} onChange={set('interest_type')} options={[{ value: 'flat', label: 'Flat' }, { value: 'reducing', label: 'Reducing' }]} /></div>
        </div>
        <div className="field">
          <label className="field-label slider-label" htmlFor="share">Max share of net cash for repayment <b className="tnum">{f.share}%</b></label>
          <input id="share" type="range" className="slider" min="10" max="80" step="5" value={f.share} onChange={set('share')} style={{ '--p': `${((f.share - 10) / 70) * 100}%` }} aria-valuetext={`${f.share} percent`} />
          <div className="slider-scale"><span>10% very safe</span><span>35% recommended</span><span>80% tight</span></div>
        </div>
        {err && <p className="form-err" role="alert">{err}</p>}
        <Button type="submit" icon={Sparkles} loading={busy} size="lg" block>Suggest schedule</Button>
      </form>
      {res && (
        <div className="sug-results">
          {res.map((o, i) => {
            const ok = o.amount != null && o.term_count != null;
            return (
              <motion.div key={o.frequency} className={`sug-card${ok ? '' : ' sug-na'}`} initial={{ opacity: 0, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: i * 0.08, type: 'spring', stiffness: 260, damping: 24 }}>
                <span className="sug-freq">{cap(o.frequency)}</span>
                {ok ? (
                  <>
                    <strong className="sug-amt tnum"><CountUp value={o.amount} duration={700} delay={i * 80} format={(v) => rupee(v, { round: true })} /></strong>
                    <span className="sug-line">per {FREQ_UNIT[o.frequency]} for {plural(o.term_count, 'installment')}</span>
                  </>
                ) : <span className="sug-line">Not enough cash data yet</span>}
                <span className="sug-safe">Safe up to {rupee(o.safe_payment, { round: true })} / {FREQ_UNIT[o.frequency]}</span>
              </motion.div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default function Planner() {
  const { data: risk, error, loading, reload } = useApi('/planner/risk');
  if (loading && !risk) return <PageSkeleton><Skeleton w="45%" h={30} /><Skeleton h={220} r={20} className="mt" /><Skeleton h={160} r={20} className="mt" /></PageSkeleton>;

  const f = risk?.factors || {};
  const items = (risk?.items || []).slice(0, 10);
  const level = risk?.overall_level || 'low';
  const ai = risk?.advice_source === 'claude';

  return (
    <Stagger className="page">
      <Rise className="page-head"><div><h1 className="page-title">Planner</h1><p className="page-sub">Can you afford your next payments?</p></div></Rise>

      <div className="planner-grid">
        <div className="col">
          {error && !risk ? (
            <Rise><EmptyState art="search" title="Couldn't load your risk check" text={error.message} action={<Button onClick={reload}>Try again</Button>} /></Rise>
          ) : (
            <>
              <Rise>
                <Card className="risk-card">
                  <CardHead title="Repayment risk" action={<Badge tone={LEVEL[level]?.tone} dot>{LEVEL[level]?.label}</Badge>} />
                  {risk?.has_data === false ? (
                    <EmptyState compact art="cash" title="Not enough data yet" text="Log a few days of sales and expenses so we can estimate your repayment risk." />
                  ) : (
                    <>
                      <Gauge score={risk?.overall_score} level={level} />
                      <div className="factor-chips">
                        <span className="fchip"><Activity size={15} aria-hidden="true" />Income <b>{volLabel(Number(f.volatility) || 0)}</b></span>
                        <span className="fchip"><CalendarClock size={15} aria-hidden="true" />Late payments <b>{Math.round((Number(f.late_rate) || 0) * 100)}%</b></span>
                        <span className="fchip"><Wallet size={15} aria-hidden="true" />Avg daily net <b className="tnum">{signedRupee(Math.round(Number(f.avg_daily_net) || 0))}</b></span>
                      </div>
                    </>
                  )}
                </Card>
              </Rise>

              <Rise>
                <Card className={`advice advice-${level}`}>
                  <div className="advice-head">
                    <span className="advice-ic">{ai ? <Sparkles size={18} aria-hidden="true" /> : <Bot size={18} aria-hidden="true" />}</span>
                    <strong>Your advice</strong>
                    <Badge tone={ai ? 'brand' : 'neutral'} icon={ai ? Sparkles : undefined} className="advice-badge">{ai ? 'Claude AI' : 'Rule-based'}</Badge>
                  </div>
                  <p className="advice-text">{risk?.advice || 'Add a loan and log your daily cash to get personalised advice.'}</p>
                </Card>
              </Rise>

              <Rise>
                <Card>
                  <CardHead title="Can I afford it?" sub="Expected cash vs. what's due by each date" />
                  {items.length === 0 ? <EmptyState compact art="loans" title="No unpaid installments" text="You're all clear. Nothing to cover right now." />
                    : <ul className="cov-list">{items.map((it) => <Coverage key={it.installment_id} item={it} />)}</ul>}
                </Card>
              </Rise>
            </>
          )}
        </div>
        <div className="col"><Rise><Suggest /></Rise></div>
      </div>
    </Stagger>
  );
}
