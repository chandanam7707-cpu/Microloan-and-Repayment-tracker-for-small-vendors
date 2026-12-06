import { lazy, Suspense, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CalendarClock, CheckCircle2, ChevronRight, HandCoins, PiggyBank, Plus, TrendingUp } from 'lucide-react';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSheets } from '../context/SheetsContext.jsx';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import CountUp, { Money } from '../components/ui/CountUp.jsx';
import { ProgressRing } from '../components/ui/Progress.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Sparkline from '../components/ui/Sparkline.jsx';
import RemindersCard from '../components/ui/RemindersCard.jsx';
import { useT } from '../i18n/LangContext.jsx';
import { PageSkeleton, Skeleton, SkeletonCard } from '../components/ui/Skeleton.jsx';
import { dayLabel, dueInfo, fmtDate, fmtDateLong, greeting, parseDate, rupee, statusLabel, today } from '../lib/format.js';
import ModuleTiles from '../components/ui/ModuleTiles.jsx';

const ForecastChart = lazy(() => import('../components/charts/ForecastChart.jsx'));

function DashSkeleton() {
  return (
    <PageSkeleton>
      <Skeleton w="50%" h={30} /><Skeleton w="30%" h={14} className="mt-sm" />
      <div className="dash-top mt"><SkeletonCard h={180} /><SkeletonCard h={180} /></div>
      <div className="stat-grid mt">{[0, 1, 2, 3].map((i) => <SkeletonCard key={i} lines={2} h={100} />)}</div>
    </PageSkeleton>
  );
}

function Hero({ d }) {
  const { openLoan } = useSheets();
  const { t, tn } = useT();
  const owe = Number(d.total_outstanding) || 0;
  const total = Number(d.total_repayable) || 0;
  const paid = Number(d.total_paid) || 0;
  const pct = total > 0 ? Math.round((paid / total) * 100) : 0;
  return (
    <Card className="hero">
      <i className="hero-blob hero-blob-1" aria-hidden="true" /><i className="hero-blob hero-blob-2" aria-hidden="true" />
      <div className="hero-body">
        <div className="hero-text">
          <span className="hero-label">{t('dash.totalOwe')}</span>
          <strong className="hero-amount"><CountUp value={owe} /></strong>
          <span className="hero-sub">
            {d.active_loans ? <>{tn('dash.activeLoans', d.active_loans)}{total ? <> &middot; {t('dash.paidAmt', { amt: rupee(paid, { round: true }) })}</> : null}</> : t('dash.debtFree')}
          </span>
        </div>
        {total > 0 ? (
          <ProgressRing value={pct} size={104} stroke={11} light label={t('dash.repaidAria', { n: pct })}>
            <span className="ring-pct tnum">{pct}%</span><span className="ring-cap">{t('dash.repaid')}</span>
          </ProgressRing>
        ) : (
          <Button variant="light" icon={Plus} onClick={openLoan} size="sm">{t('dash.addLoan')}</Button>
        )}
      </div>
    </Card>
  );
}

function NextDue({ d }) {
  const { t } = useT();
  const next = d.next_due || (d.upcoming?.[0] && { ...d.upcoming[0], amount: d.upcoming[0].amount ?? d.upcoming[0].amount_due - (d.upcoming[0].amount_paid || 0) });
  if (!next) {
    return (
      <Card className="next next-empty">
        <span className="next-ic tone-good"><CheckCircle2 size={22} aria-hidden="true" /></span>
        <div><strong>{t('dash.nothingDue')}</strong><p className="muted">{t('dash.caughtUp')}</p></div>
      </Card>
    );
  }
  const info = dueInfo(next.due_date);
  return (
    <Card as={Link} to={`/loans/${next.loan_id}`} className={`next next-${info.tone}`}>
      <div className="next-top">
        <span className={`next-ic tone-${info.tone}`}><CalendarClock size={22} aria-hidden="true" /></span>
        <Badge tone={info.tone} dot>{info.text}</Badge>
      </div>
      <span className="eyebrow">{t('dash.nextPayment')}</span>
      <strong className="next-amt"><Money value={next.amount} /></strong>
      <span className="next-meta">{next.lender} &middot; {fmtDate(next.due_date, { year: true })}</span>
      <span className="next-go">{t('dash.viewLoan')} <ChevronRight size={16} aria-hidden="true" /></span>
    </Card>
  );
}

function Stats({ d }) {
  const { t, tn } = useT();
  const overdue = Number(d.overdue_installments) || 0;
  const net = Number(d.net_cash_30d) || 0;
  const streak = Number(d.logging_streak) || 0;
  const spark = (d.spark || []).map((s) => s.net);
  return (
    <div className="stat-grid">
      <Rise className={`stat ${overdue ? 'stat-bad' : 'stat-good'}`}>
        <span className="stat-ic">{overdue ? <AlertTriangle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}</span>
        <span className="stat-label">{t('dash.overdue')}</span>
        <strong className="stat-val tnum">{overdue}</strong>
        <span className="stat-note">{overdue ? tn('dash.lateInst', overdue) : t('dash.allOnTime')}</span>
      </Rise>
      <Rise className="stat">
        <span className="stat-ic tone-brand"><PiggyBank size={18} aria-hidden="true" /></span>
        <span className="stat-label">{t('dash.paidThisMonth')}</span>
        <strong className="stat-val"><Money value={d.paid_this_month ?? 0} round /></strong>
        <span className="stat-note">{t('dash.towardLoans')}</span>
      </Rise>
      <Rise className="stat">
        <span className={`stat-ic ${net >= 0 ? 'tone-good' : 'tone-bad'}`}><TrendingUp size={18} aria-hidden="true" /></span>
        <span className="stat-label">{t('dash.net30')}</span>
        <strong className={`stat-val ${net < 0 ? 'neg' : ''}`}><Money value={net} round signed /></strong>
        <span className="stat-spark">{spark.length > 1 ? <Sparkline values={spark} tone={net >= 0 ? 'good' : 'bad'} width={110} /> : <span className="stat-note">{t('dash.last30')}</span>}</span>
      </Rise>
      <Rise className="stat">
        <span className="stat-ic stat-emoji" aria-hidden="true">{'🔥'}</span>
        <span className="stat-label">{t('dash.streak')}</span>
        <strong className="stat-val tnum">{streak}<small> {streak === 1 ? t('dash.day') : t('dash.days')}</small></strong>
        <span className="stat-note">{streak ? t('dash.keepGoing') : t('dash.logToday')}</span>
      </Rise>
    </div>
  );
}

const ACT = {
  income: { icon: ArrowDownLeft, tone: 'good', sign: 1 },
  expense: { icon: ArrowUpRight, tone: 'bad', sign: -1 },
  payment: { icon: HandCoins, tone: 'brand', sign: -1 },
};

function Activity({ items, openCash }) {
  const { t } = useT();
  if (!items?.length) {
    return <EmptyState compact art="activity" title={t('dash.noActivity')} text={t('dash.noActivityText')} action={<Button size="sm" icon={Plus} onClick={() => openCash({ type: 'income' })}>{t('dash.logSale')}</Button>} />;
  }
  return (
    <ol className="timeline">
      {items.map((a, i) => {
        const m = ACT[a.kind] || ACT.expense;
        const body = (
          <>
            <span className={`tl-dot tone-${m.tone}`}><m.icon size={15} aria-hidden="true" /></span>
            <span className="tl-text"><strong>{a.label || a.kind}</strong><small>{dayLabel(a.date)}</small></span>
            <span className={`tl-amt tnum ${m.sign > 0 ? 'pos' : ''}`}>{m.sign > 0 ? '+' : '−'}{rupee(a.amount, { round: false })}</span>
          </>
        );
        return (
          <li key={`${a.kind}-${a.id}-${i}`} className="tl-item">
            {a.loan_id ? <Link to={`/loans/${a.loan_id}`} className="tl-row">{body}</Link> : <div className="tl-row">{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { t, tn } = useT();
  const { openCash } = useSheets();
  const dash = useApi('/dashboard');
  const fc = useApi('/planner/forecast', { optional: true });
  const act = useApi('/activity?limit=8', { optional: true });
  const rem = useApi('/reminders', { optional: true });
  const d = dash.data;
  useEffect(() => {
    if (d && window.location.hash === '#reminders') document.getElementById('reminders')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [d, rem.data]);

  if (dash.error && !d) return <div className="page"><EmptyState art="search" title={t('dash.loadFail')} text={dash.error.message} action={<Button onClick={dash.reload}>{t('common.tryAgain')}</Button>} /></div>;
  if (!d) return <DashSkeleton />;

  const name = (d.user?.name || user?.name || '').split(' ')[0];
  const red = (fc.data?.items || []).filter((i) => i.level === 'red');
  const upcoming = d.upcoming || [];

  return (
    <Stagger className="page">
      <Rise className="page-head">
        <div>
          <h1 className="page-title">{greeting()}{name ? `, ${name}` : ''}</h1>
          <p className="page-sub">{fmtDateLong(today())}</p>
        </div>
      </Rise>

      <Rise><ModuleTiles /></Rise>

      <div className="dash-top">
        <Rise className="dash-top-main"><Hero d={d} /></Rise>
        <Rise className="dash-top-side"><NextDue d={d} /></Rise>
      </div>

      <Stats d={d} />

      {rem.data?.count > 0 && <Rise><RemindersCard data={rem.data} /></Rise>}

      {red.length > 0 && (
        <Rise>
          <Link to="/planner" className="alert-banner">
            <span className="alert-ic"><AlertTriangle size={22} aria-hidden="true" /></span>
            <span className="alert-text"><strong>{t('dash.headsUp')}</strong><small>{tn('dash.mayNotCover', red.length)}</small></span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </Rise>
      )}

      <div className="dash-cols">
        <div className="col">
          <Rise>
            <Card>
              <CardHead title={t('dash.upcoming')} action={<Link to="/loans" className="link-sm">{t('dash.allLoans')}</Link>} />
              {upcoming.length === 0 ? (
                <EmptyState compact art="loans" title={t('dash.nothingDue')} text={t('dash.addToStart')} />
              ) : (
                <ul className="up-list">
                  {upcoming.map((i) => {
                    const dt = parseDate(i.due_date);
                    const info = dueInfo(i.due_date);
                    const amt = i.amount ?? (i.amount_due - (i.amount_paid || 0));
                    return (
                      <li key={i.id}>
                        <Link to={`/loans/${i.loan_id}`} className="up-row">
                          <span className={`up-date tone-${i.status === 'overdue' ? 'bad' : 'neutral'}`}><b>{dt.getDate()}</b><small>{fmtDate(i.due_date).split(' ')[1]}</small></span>
                          <span className="up-text"><strong>{i.lender}</strong><small>{info.text}</small></span>
                          <span className="up-right"><strong className="tnum">{rupee(amt)}</strong><Badge status={i.status}>{statusLabel(i.status)}</Badge></span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </Rise>

          <Rise>
            <Card>
              <CardHead title={t('dash.next30')} sub={t('dash.expectedNet')} />
              {fc.data?.has_data ? (
                <Suspense fallback={<Skeleton h={220} r={14} />}><ForecastChart data={fc.data.projection} /></Suspense>
              ) : fc.loading ? <Skeleton h={220} r={14} /> : (
                <EmptyState compact art="cash" title={t('dash.fcNeedsTitle')} text={t('dash.fcNeedsText')} action={<Button size="sm" icon={Plus} onClick={() => openCash({ type: 'income' })}>{t('dash.logSale')}</Button>} />
              )}
            </Card>
          </Rise>
        </div>

        <div className="col">
          <Rise>
            <Card>
              <CardHead title={t('dash.recent')} />
              {act.loading && !act.data ? <div className="stack">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={44} r={12} />)}</div> : <Activity items={act.data} openCash={openCash} />}
            </Card>
          </Rise>
        </div>
      </div>
    </Stagger>
  );
}
