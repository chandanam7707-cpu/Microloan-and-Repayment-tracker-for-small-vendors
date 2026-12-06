import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CalendarClock, ChevronRight, Phone, Plus, Search, X } from 'lucide-react';
import { useApi } from '../hooks/useApi.js';
import { useSheets } from '../context/SheetsContext.jsx';
import { useT } from '../i18n/LangContext.jsx';
import { Rise, Stagger } from '../components/ui/Card.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { Select } from '../components/ui/Field.jsx';
import { ProgressBar } from '../components/ui/Progress.jsx';
import { PageSkeleton, Skeleton, SkeletonCard } from '../components/ui/Skeleton.jsx';
import { dueInfo, fmtDate, freqLabel, interestLabel, rupee, statusLabel } from '../lib/format.js';

export function LoanCard({ loan: l, index = 0 }) {
  const { t } = useT();
  const closed = l.status === 'closed';
  const pct = l.progress_pct ?? (l.total_repayable ? Math.round((l.total_paid / l.total_repayable) * 100) : 0);
  const info = l.next_due ? dueInfo(l.next_due.due_date) : null;
  return (
    <motion.div layout initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }} transition={{ type: 'spring', stiffness: 280, damping: 26, delay: Math.min(index, 8) * 0.045 }}>
      <Link to={`/loans/${l.id}`} className={`loan-card${closed ? ' is-closed' : ''}`}>
        <div className="loan-card-top">
          <div className="loan-card-title">
            <strong>{l.lender}</strong>
            <small>{rupee(l.principal, { round: true })} &middot; {l.interest_rate}% {interestLabel(l.interest_type)} &middot; {freqLabel(l.frequency)}</small>
          </div>
          <Badge status={l.status} dot>{statusLabel(l.status)}</Badge>
        </div>
        <div className="loan-card-amt">
          <div><span className="eyebrow">{closed ? t('loans.totalPaid') : t('loans.outstanding')}</span><strong className="tnum">{rupee(closed ? l.total_paid : l.outstanding, { round: true })}</strong></div>
          <span className="loan-pct tnum">{pct}%</span>
        </div>
        <ProgressBar value={pct} tone={closed ? 'good' : 'brand'} label={t('loans.repaidAria', { name: l.lender })} delay={0.15 + index * 0.04} />
        <div className="loan-card-foot">
          <span className="loan-count">{l.installment_count != null ? t('loans.nOfN', { a: l.paid_count ?? 0, b: l.installment_count }) : t('loans.paidAmt', { amt: rupee(l.total_paid, { round: true }) })}</span>
          <span className="loan-chips">
            {l.overdue_count > 0 && <Badge tone="bad" icon={AlertTriangle}>{t('loans.nOverdue', { n: l.overdue_count })}</Badge>}
            {!closed && info && <Badge tone={info.tone === 'bad' ? 'neutral' : info.tone} icon={CalendarClock}>{info.tone === 'bad' ? fmtDate(l.next_due.due_date) : info.text}</Badge>}
            {closed && <Badge tone="good">{t('loans.fullyRepaid')}</Badge>}
          </span>
          <ChevronRight size={18} className="loan-go" aria-hidden="true" />
        </div>
      </Link>
    </motion.div>
  );
}

/** Group loans by lender name (case-insensitive) for the "By lender" view. */
export function groupByLender(loans) {
  const map = new Map();
  for (const l of loans) {
    const key = String(l.lender || '').trim().toLowerCase();
    const g = map.get(key) || { key, name: l.lender, phone: null, loans: [], borrowed: 0, outstanding: 0, overdue: 0, fees: 0 };
    g.loans.push(l);
    g.phone = g.phone || l.lender_phone || null;
    g.borrowed += Number(l.principal) || 0;
    if (l.status !== 'closed') g.outstanding += Number(l.outstanding) || 0;
    g.overdue += Number(l.overdue_count) || 0;
    g.fees += Number(l.late_fee_accrued) || 0;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name));
}

function LenderCard({ g, index, onOpen }) {
  const { t, tn } = useT();
  return (
    <motion.div layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ delay: Math.min(index, 8) * 0.04 }} className="lender-card">
      <div className="lender-top">
        <div className="loan-card-title"><strong>{g.name}</strong><small>{tn('loans.lenderCount', g.loans.length)}</small></div>
        {g.overdue > 0 && <Badge tone="bad" icon={AlertTriangle}>{t('loans.nOverdue', { n: g.overdue })}</Badge>}
      </div>
      <dl className="lender-stats">
        <div><dt>{t('loans.outstanding')}</dt><dd className="tnum">{rupee(g.outstanding, { round: true })}</dd></div>
        <div><dt>{t('loans.borrowed')}</dt><dd className="tnum">{rupee(g.borrowed, { round: true })}</dd></div>
        {g.fees > 0 && <div><dt>{t('loans.lateFees')}</dt><dd className="tnum">{rupee(g.fees)}</dd></div>}
      </dl>
      <div className="lender-actions">
        <Button size="sm" variant="soft" onClick={() => onOpen(g.name)}>{t('loans.view')}</Button>
        {g.phone && <a className="btn btn-soft btn-sm" href={`tel:${String(g.phone).replace(/[^\d+]/g, '')}`}><Phone size={16} aria-hidden="true" /><span>{t('common.call')}</span></a>}
      </div>
    </motion.div>
  );
}

const nextDueKey = (l) => l.next_due?.due_date || '9999-12-31';

export default function Loans() {
  const { openLoan } = useSheets();
  const { t, tn } = useT();
  const { data, error, loading, reload } = useApi('/loans');
  const [filter, setFilter] = useState('active');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [view, setView] = useState('loans');
  const loans = data || [];

  const counts = useMemo(() => ({
    active: loans.filter((l) => l.status !== 'closed').length,
    overdue: loans.filter((l) => l.status !== 'closed' && l.overdue_count > 0).length,
    closed: loans.filter((l) => l.status === 'closed').length,
    all: loans.length,
  }), [loans]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = loans.filter((l) => {
      if (filter === 'closed' && l.status !== 'closed') return false;
      if (filter === 'active' && l.status === 'closed') return false;
      if (filter === 'overdue' && !(l.status !== 'closed' && l.overdue_count > 0)) return false;
      if (needle && !`${l.lender} ${l.notes || ''}`.toLowerCase().includes(needle)) return false;
      return true;
    });
    if (sort === 'due') list.sort((a, b) => nextDueKey(a).localeCompare(nextDueKey(b)));
    else if (sort === 'owed') list.sort((a, b) => (Number(b.outstanding) || 0) - (Number(a.outstanding) || 0));
    return list;
  }, [loans, filter, q, sort]);

  const lenders = useMemo(() => groupByLender(shown), [shown]);
  const owed = useMemo(() => loans.filter((l) => l.status !== 'closed').reduce((s, l) => s + (Number(l.outstanding) || 0), 0), [loans]);

  const openLender = (name) => { setQ(name); setFilter('all'); setView('loans'); };

  if (error && !data) return <div className="page"><EmptyState art="search" title={t('loans.loadFail')} text={error.message} action={<Button onClick={reload}>{t('common.tryAgain')}</Button>} /></div>;
  if (loading && !data) return (
    <PageSkeleton>
      <Skeleton w="40%" h={30} /><Skeleton h={46} r={14} className="mt" />
      <div className="loan-grid mt">{[0, 1, 2].map((i) => <SkeletonCard key={i} h={170} />)}</div>
    </PageSkeleton>
  );

  const emptyFor = filter === 'closed' ? ['loans.noClosedTitle', 'loans.noClosedText'] : filter === 'overdue' ? ['loans.noOverdueTitle', 'loans.noOverdueText'] : ['loans.noActiveTitle', 'loans.noActiveText'];

  return (
    <Stagger className="page">
      <Rise className="page-head">
        <div>
          <h1 className="page-title">{t('loans.title')}</h1>
          <p className="page-sub">{counts.active ? t('loans.sub', { count: tn('dash.activeLoans', counts.active), amt: rupee(owed, { round: true }) }) : t('loans.subEmpty')}</p>
        </div>
        <Button icon={Plus} onClick={openLoan} className="head-cta">{t('loans.new')}</Button>
      </Rise>

      {loans.length > 0 && (
        <>
          <Rise>
            <Segmented label={t('loans.filter')} value={filter} onChange={setFilter} className="filter-seg" options={[
              { value: 'active', label: t('loans.fActive'), count: counts.active },
              { value: 'overdue', label: t('loans.fOverdue'), count: counts.overdue },
              { value: 'closed', label: t('loans.fClosed'), count: counts.closed },
              { value: 'all', label: t('loans.fAll'), count: counts.all },
            ]} />
          </Rise>
          <Rise className="loan-tools">
            <div className="search-box">
              <Search size={18} className="search-ic" aria-hidden="true" />
              <input className="input search-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('loans.search')} aria-label={t('loans.searchAria')} />
              {q && <button type="button" className="icon-btn icon-btn-sm search-clear" aria-label={t('loans.clear')} onClick={() => setQ('')}><X size={16} aria-hidden="true" /></button>}
            </div>
            <div className="loan-tools-row">
              <Segmented label={t('loans.view')} size="sm" block={false} value={view} onChange={setView} options={[{ value: 'loans', label: t('loans.byLoan') }, { value: 'lenders', label: t('loans.byLender') }]} />
              {view === 'loans' && (
                <div className="sort-select">
                  <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t('loans.sortBy')}>
                    <option value="newest">{t('loans.sortNewest')}</option>
                    <option value="due">{t('loans.sortDue')}</option>
                    <option value="owed">{t('loans.sortOwed')}</option>
                  </Select>
                </div>
              )}
            </div>
          </Rise>
        </>
      )}

      {loans.length === 0 ? (
        <Rise><EmptyState art="loans" title={t('loans.emptyTitle')} text={t('loans.emptyText')} action={<Button icon={Plus} onClick={openLoan}>{t('loans.addALoan')}</Button>} /></Rise>
      ) : shown.length === 0 ? (
        <Rise>
          {q.trim()
            ? <EmptyState art="search" compact title={t('loans.noMatchTitle')} text={t('loans.noMatchText')} action={<Button variant="soft" onClick={() => { setQ(''); setFilter('all'); }}>{t('loans.clear')}</Button>} />
            : <EmptyState art="search" compact title={t(emptyFor[0])} text={t(emptyFor[1])} action={<Button variant="soft" onClick={() => setFilter('all')}>{t('loans.showAll')}</Button>} />}
        </Rise>
      ) : view === 'lenders' ? (
        <motion.div className="loan-grid" layout>
          <AnimatePresence mode="popLayout" initial>
            {lenders.map((g, i) => <LenderCard key={g.key} g={g} index={i} onOpen={openLender} />)}
          </AnimatePresence>
        </motion.div>
      ) : (
        <motion.div className="loan-grid" layout>
          <AnimatePresence mode="popLayout" initial>
            {shown.map((l, i) => <LoanCard key={l.id} loan={l} index={i} />)}
          </AnimatePresence>
        </motion.div>
      )}
    </Stagger>
  );
}
