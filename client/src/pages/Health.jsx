import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, CalendarCheck, FileSpreadsheet, FileText, HeartPulse, Lightbulb, Sparkles } from 'lucide-react';
import { api, downloadFile } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useT } from '../i18n/LangContext.jsx';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { Select } from '../components/ui/Field.jsx';
import { PageSkeleton, Skeleton } from '../components/ui/Skeleton.jsx';
import { printStatement } from '../lib/printDoc.js';
import { fmtDate, rupee } from '../lib/format.js';
import { healthBand, healthScore, indicators, localAdvice, tips as buildTips } from '../lib/modules.js';

function ScoreRing({ score }) {
  const { t } = useT();
  const r = 52; const c = 2 * Math.PI * r; const v = Math.max(0, Math.min(100, score));
  return (
    <div className="score-ring" role="img" aria-label={t('hl.ariaScore', { score: Math.round(v) })}>
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle className="track" cx="66" cy="66" r={r} fill="none" strokeWidth="12" />
        <motion.circle className="val" cx="66" cy="66" r={r} fill="none" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v / 100) }} transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <div className="score-read"><strong className="tnum">{Math.round(v)}</strong><span>{t('hl.outOf')}</span></div>
    </div>
  );
}

function Statements({ loans }) {
  const { user } = useAuth();
  const toast = useToast();
  const { t } = useT();
  const [id, setId] = useState('');
  const [busy, setBusy] = useState('');
  const first = loans.find((l) => l.status !== 'closed') || loans[0];
  const sel = id || (first ? String(first.id) : '');

  const run = (key, fn) => async () => {
    setBusy(key);
    try { await fn(); } catch (e) { toast.error(e.message || t('hl.dlFail')); } finally { setBusy(''); }
  };
  const pdf = run('pdf', async () => {
    const loan = await api(`/loans/${sel}`);
    printStatement(loan, user);
    toast.info(t('hl.pdfHint'));
  });

  return (
    <Card>
      <CardHead icon={FileText} title={t('hl.stmtTitle')} sub={t('hl.stmtSub')} />
      {loans.length === 0 ? (
        <EmptyState compact art="loans" title={t('hl.noLoansT')} text={t('hl.noLoansX')} />
      ) : (
        <div className="stmt-actions">
          <div className="field">
            <label className="field-label" htmlFor="stmt-loan">{t('hl.chooseLoan')}</label>
            <Select id="stmt-loan" value={sel} onChange={(e) => setId(e.target.value)}>
              {loans.map((l) => <option key={l.id} value={l.id}>{l.lender} · {rupee(l.principal, { round: true })}{l.status === 'closed' ? ` (${t('hl.closed')})` : ''}</option>)}
            </Select>
          </div>
          <Button icon={FileText} size="lg" block loading={busy === 'pdf'} onClick={pdf}>{t('hl.dlPdf')}</Button>
          <div className="stmt-csv">
            <Button variant="soft" icon={FileSpreadsheet} loading={busy === 'loans'} onClick={run('loans', () => downloadFile('/export/loans.csv', 'loan-schedules.csv'))}>{t('hl.csvLoans')}</Button>
            <Button variant="soft" icon={FileSpreadsheet} loading={busy === 'cash'} onClick={run('cash', () => downloadFile('/export/cash.csv', 'cash-log.csv'))}>{t('hl.csvCash')}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Health() {
  const { t, tn } = useT();
  const risk = useApi('/planner/risk');
  const dash = useApi('/dashboard');
  const loansQ = useApi('/loans');
  const r = risk.data; const d = dash.data; const loans = loansQ.data || [];

  const ind = useMemo(() => (r && d ? indicators(r, d) : null), [r, d]);
  if ((risk.loading && !r) || (dash.loading && !d)) return <PageSkeleton><Skeleton w="55%" h={30} /><Skeleton h={220} r={20} className="mt" /><Skeleton h={200} r={20} className="mt" /></PageSkeleton>;

  const hasData = r?.has_data !== false;
  const score = hasData && r ? healthScore(r.overall_score) : null;
  const band = score != null ? healthBand(score) : null;
  const ai = r?.advice_source === 'claude';
  const tipList = ind ? buildTips(ind, hasData) : [];
  const nd = t('hl.noData');
  // Claude-written advice (when an API key is set) is shown as the server sent it; rule-based advice follows the chosen language.
  const adviceText = !r ? t('hl.defaultAdvice') : ai && r.advice ? r.advice
    : localAdvice(r).map((a) => t(a.key, a.vars ? { amt: rupee(a.vars.shortfall, { round: true }), date: fmtDate(a.vars.due_date) } : undefined)).join(' ');

  return (
    <Stagger className="page mod-blue">
      <Rise className="page-head"><div><h1 className="page-title">{t('hl.title')}</h1><p className="page-sub">{t('hl.sub')}</p></div></Rise>

      <div className="mod-grid">
        <div className="mod-col">
          <Rise>
            <Card>
              <CardHead icon={HeartPulse} title={t('hl.finHealth')} action={band && <Badge tone={band.tone} dot>{t(`hl.${band.key}`)}</Badge>} />
              {score == null || risk.error ? (
                <EmptyState compact art="cash" title={t('hl.noDataT')} text={t('hl.noDataX')} />
              ) : (
                <div className="score-wrap">
                  <ScoreRing score={score} />
                  <div className="score-text"><strong>{t(`hl.${band.key}`)}</strong><p>{t('hl.scoreExplain')}</p></div>
                </div>
              )}
            </Card>
          </Rise>

          {ind && (
            <Rise>
              <Card>
                <CardHead icon={CalendarCheck} title={t('hl.discipline')} sub={t('hl.disciplineSub')} />
                <div className="ind-grid">
                  <div className="ind"><small>{t('hl.paidOnTime')}</small><strong className="tnum">{hasData ? `${ind.onTime}%` : nd}</strong><p>{t('hl.paidOnTimeD')}</p></div>
                  <div className="ind"><small>{t('hl.overdueNow')}</small><strong className="tnum">{ind.overdue}</strong><p>{ind.overdue ? t('hl.overdueYes') : t('hl.overdueNo')}</p></div>
                  <div className="ind"><small>{t('hl.incomePattern')}</small><strong>{hasData ? t(`hl.${ind.steady.key}`) : nd}</strong><p>{t('hl.incomeD')}</p></div>
                  <div className="ind"><small>{t('hl.streak')}</small><strong className="tnum">{tn('hl.days', ind.streak)}</strong><p>{t('hl.streakD')}</p></div>
                  <div className="ind"><small>{t('hl.kept')}</small><strong className="tnum">{ind.kept == null ? nd : `${ind.kept}%`}</strong><p>{t('hl.keptD')}</p></div>
                  <div className="ind"><small>{t('hl.paidMonth')}</small><strong className="tnum">{rupee(d?.paid_this_month || 0, { round: true })}</strong><p>{t('hl.paidMonthD')}</p></div>
                </div>
              </Card>
            </Rise>
          )}
        </div>

        <div className="mod-col">
          <Rise>
            <Card>
              <CardHead icon={ai ? Sparkles : Bot} title={t('hl.assistant')} action={<Badge tone={ai ? 'brand' : 'neutral'}>{ai ? 'Claude AI' : t('hl.rule')}</Badge>} />
              <p style={{ lineHeight: 1.55, color: 'var(--ink-2)' }}>{adviceText}</p>
              {tipList.length > 0 && (
                <ul className="tip-list" style={{ marginTop: 14 }}>
                  {tipList.map((x) => <li key={x.key}><Lightbulb size={16} aria-hidden="true" /><span>{t(x.key, x.vars)}</span></li>)}
                </ul>
              )}
            </Card>
          </Rise>
          <Rise><Statements loans={loans} /></Rise>
        </div>
      </div>
    </Stagger>
  );
}
