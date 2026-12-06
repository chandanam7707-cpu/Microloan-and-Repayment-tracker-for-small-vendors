import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, Plus, Search, Trash2, X, Pencil } from 'lucide-react';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useData } from '../hooks/useData.js';
import { useIsMobile } from '../hooks/useMedia.js';
import { useSheets } from '../context/SheetsContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Button, { IconButton } from '../components/ui/Button.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import CountUp from '../components/ui/CountUp.jsx';
import { Input } from '../components/ui/Field.jsx';
import { PageSkeleton, Skeleton, SkeletonCard } from '../components/ui/Skeleton.jsx';
import { CATEGORIES } from '../components/sheets/CashSheet.jsx';
import { catColor } from '../components/charts/catColor.js';
import { addDays, cap, dayLabel, rupee, signedRupee, today } from '../lib/format.js';

const CashBarChart = lazy(() => import('../components/charts/CashBarChart.jsx'));
const CategoryDonut = lazy(() => import('../components/charts/CategoryDonut.jsx'));
const CAT_ICON = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.icon]));

function SwipeRow({ children, onDelete, onTap, label }) {
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const dragged = useRef(false);
  const snap = (to) => { animate(x, to, { type: 'spring', stiffness: 500, damping: 40 }); setOpen(to !== 0); };
  return (
    <div className="swipe">
      <button type="button" className="swipe-del" onClick={onDelete} aria-label={`Delete ${label}`} tabIndex={open ? 0 : -1}><Trash2 size={20} aria-hidden="true" /><span>Delete</span></button>
      <motion.div
        className="swipe-front" style={{ x }} drag="x" dragDirectionLock dragConstraints={{ left: -92, right: 0 }} dragElastic={{ left: 0.12, right: 0.04 }} dragMomentum={false}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={(_, i) => { snap(i.offset.x < -46 || i.velocity.x < -450 ? -92 : 0); setTimeout(() => { dragged.current = false; }, 120); }}
        onTap={() => { if (dragged.current) return; if (open) snap(0); else onTap(); }}
      >
        {children}
      </motion.div>
    </div>
  );
}

function EntryBody({ e, actions }) {
  const Icon = CAT_ICON[e.category] || (e.type === 'income' ? ArrowDownLeft : ArrowUpRight);
  const inc = e.type === 'income';
  return (
    <>
      <span className={`entry-ic tone-${inc ? 'good' : 'bad'}`}><Icon size={19} aria-hidden="true" /></span>
      <span className="entry-text"><strong>{cap(e.category || (inc ? 'Sale' : 'Expense'))}</strong>{e.note ? <small>{e.note}</small> : null}</span>
      {actions}
      <span className={`entry-amt tnum ${inc ? 'pos' : ''}`}>{inc ? '+' : '−'}{rupee(e.amount)}</span>
    </>
  );
}

export default function CashFlow() {
  const toast = useToast();
  const { bump } = useData();
  const mobile = useIsMobile();
  const { openCash } = useSheets();
  const [days, setDays] = useState(14);
  const [catType, setCatType] = useState('expense');
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const from = addDays(today(), -(days - 1));

  const summary = useApi(`/cash/summary?days=${days}`);
  const entriesQ = useApi(`/cash?from=${from}`);
  const cats = useApi(`/cash/categories?days=${days}`, { optional: true });

  const entries = entriesQ.data || [];
  const totals = summary.data?.totals || { income: 0, expense: 0, net: 0 };

  const catData = useMemo(() => {
    let rows = cats.data;
    if (!Array.isArray(rows)) {
      const m = new Map();
      entries.forEach((e) => { const k = `${e.type}|${e.category || 'other'}`; const r = m.get(k) || { type: e.type, category: e.category || 'other', total: 0, count: 0 }; r.total += e.amount; r.count += 1; m.set(k, r); });
      rows = [...m.values()];
    }
    return rows.filter((r) => r.type === catType).sort((a, b) => b.total - a.total);
  }, [cats.data, entries, catType]);
  const catTotal = catData.reduce((s, r) => s + r.total, 0);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter((e) => (type === 'all' || e.type === type) && (!needle || `${e.category || ''} ${e.note || ''} ${e.amount}`.toLowerCase().includes(needle)));
  }, [entries, q, type]);

  const groups = useMemo(() => {
    const m = new Map();
    filtered.forEach((e) => { if (!m.has(e.date)) m.set(e.date, []); m.get(e.date).push(e); });
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([date, rows]) => ({ date, rows, net: rows.reduce((s, r) => s + (r.type === 'income' ? r.amount : -r.amount), 0) }));
  }, [filtered]);

  const remove = async (e) => {
    try { await api(`/cash/${e.id}`, { method: 'DELETE' }); toast.success('Entry deleted'); bump(); }
    catch (x) { toast.error(x.message); }
  };

  if (summary.loading && !summary.data) return (
    <PageSkeleton><Skeleton w="35%" h={30} /><Skeleton h={44} r={14} className="mt" /><div className="stat-grid3 mt">{[0, 1, 2].map((i) => <SkeletonCard key={i} lines={2} h={90} />)}</div><Skeleton h={260} r={20} className="mt" /></PageSkeleton>
  );
  if (summary.error && !summary.data) return <div className="page"><EmptyState art="search" title="Couldn't load cash flow" text={summary.error.message} action={<Button onClick={summary.reload}>Try again</Button>} /></div>;

  const daily = summary.data?.daily || [];
  const hasAny = daily.some((d) => d.income || d.expense);

  return (
    <Stagger className="page">
      <Rise className="page-head">
        <div><h1 className="page-title">Cash flow</h1><p className="page-sub">Everything coming in and going out</p></div>
        <div className="head-actions">
          <Button size="sm" variant="soft" icon={Plus} onClick={() => openCash({ type: 'expense' })}>Expense</Button>
          <Button size="sm" icon={Plus} onClick={() => openCash({ type: 'income' })}>Sale</Button>
        </div>
      </Rise>

      <Rise>
        <Segmented label="Period" value={days} onChange={setDays} className="period-seg" options={[{ value: 7, label: '7 days' }, { value: 14, label: '14 days' }, { value: 30, label: '30 days' }]} />
      </Rise>

      <div className="stat-grid3">
        <Rise className="stat stat-flow"><span className="stat-ic tone-good"><ArrowDownLeft size={18} aria-hidden="true" /></span><span className="stat-label">Sales</span><strong className="stat-val tnum"><CountUp value={totals.income} /></strong></Rise>
        <Rise className="stat stat-flow"><span className="stat-ic tone-bad"><ArrowUpRight size={18} aria-hidden="true" /></span><span className="stat-label">Expenses</span><strong className="stat-val tnum"><CountUp value={totals.expense} /></strong></Rise>
        <Rise className={`stat stat-flow ${totals.net >= 0 ? 'stat-good' : 'stat-bad'}`}><span className="stat-ic">{totals.net >= 0 ? <ArrowDownLeft size={18} aria-hidden="true" /> : <ArrowUpRight size={18} aria-hidden="true" />}</span><span className="stat-label">Net</span><strong className="stat-val tnum"><CountUp value={totals.net} format={(v) => signedRupee(Math.round(v))} /></strong></Rise>
      </div>

      <div className="cash-charts">
        <Rise>
          <Card>
            <CardHead title="Sales vs expenses" action={<span className="legend"><i style={{ background: 'var(--chart-income)' }} />Sales<i style={{ background: 'var(--chart-expense)' }} />Expenses</span>} />
            {hasAny ? <Suspense fallback={<Skeleton h={240} r={14} />}><CashBarChart data={daily} /></Suspense>
              : <EmptyState compact art="cash" title="No entries in this period" text="Log a sale or an expense to see your trends." action={<Button size="sm" icon={Plus} onClick={() => openCash({ type: 'income' })}>Log a sale</Button>} />}
          </Card>
        </Rise>
        <Rise>
          <Card>
            <CardHead title="By category" action={<Segmented size="sm" block={false} label="Category type" value={catType} onChange={setCatType} options={[{ value: 'expense', label: 'Expenses' }, { value: 'income', label: 'Sales' }]} />} />
            {catData.length ? (
              <div className="cat-wrap">
                <Suspense fallback={<Skeleton h={190} r={999} w={190} />}><CategoryDonut data={catData} total={catTotal} label={catType === 'income' ? 'Sales' : 'Spent'} height={190} /></Suspense>
                <ul className="cat-legend">
                  {catData.map((c, i) => (
                    <li key={c.category}><i style={{ background: catColor(i) }} /><span>{cap(c.category)}</span><b className="tnum">{rupee(c.total, { round: true })}</b><em className="tnum">{catTotal ? Math.round((c.total / catTotal) * 100) : 0}%</em></li>
                  ))}
                </ul>
              </div>
            ) : <EmptyState compact art="search" title="Nothing here yet" text={`No ${catType === 'income' ? 'sales' : 'expenses'} in the last ${days} days.`} />}
          </Card>
        </Rise>
      </div>

      <Rise>
        <Card pad={false} className="entries-card">
          <div className="pad entries-head">
            <CardHead title="Entries" sub={`${filtered.length} in the last ${days} days`} />
            <div className="entries-tools">
              <Input icon={Search} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search category or note" aria-label="Search entries" right={q ? <button type="button" className="icon-btn icon-btn-sm" aria-label="Clear search" onClick={() => setQ('')}><X size={16} /></button> : null} />
              <Segmented size="sm" label="Entry type" value={type} onChange={setType} options={[{ value: 'all', label: 'All' }, { value: 'income', label: 'Sales' }, { value: 'expense', label: 'Expenses' }]} />
            </div>
          </div>
          {entriesQ.loading && !entriesQ.data ? <div className="pad stack">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={52} r={14} />)}</div>
            : groups.length === 0 ? <EmptyState compact art={q || type !== 'all' ? 'search' : 'cash'} title={q || type !== 'all' ? 'No matching entries' : 'No entries yet'} text={q || type !== 'all' ? 'Try a different search or filter.' : 'Log your first sale to get started.'} />
            : (
              <div className="day-groups">
                {groups.map((g) => (
                  <section key={g.date} className="day-group">
                    <header className="day-head"><span>{dayLabel(g.date)}</span><b className={`tnum ${g.net >= 0 ? 'pos' : 'neg'}`}>{signedRupee(g.net)}</b></header>
                    <AnimatePresence initial={false}>
                      {g.rows.map((e) => (
                        <motion.div key={e.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className="entry">
                          {mobile ? (
                            <SwipeRow onDelete={() => remove(e)} onTap={() => openCash({ entry: e })} label={e.category || e.type}>
                              <div className="entry-row entry-row-m"><EntryBody e={e} /></div>
                            </SwipeRow>
                          ) : (
                            <div className="entry-row">
                              <EntryBody e={e} actions={<span className="entry-actions"><IconButton icon={Pencil} size={17} label="Edit entry" onClick={() => openCash({ entry: e })} /><IconButton icon={Trash2} size={17} label="Delete entry" className="icon-btn-danger" onClick={() => remove(e)} /></span>} />
                            </div>
                          )}
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </section>
                ))}
                {mobile && <p className="swipe-hint">Tap to edit {'·'} swipe left to delete</p>}
              </div>
            )}
        </Card>
      </Rise>
    </Stagger>
  );
}
