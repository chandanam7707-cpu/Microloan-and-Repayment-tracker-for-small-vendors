import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, Check, CircleDot, Clock, FileText, HandCoins, Pencil, Phone, Receipt, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useApi } from '../hooks/useApi.js';
import { useData } from '../hooks/useData.js';
import { useIsMobile } from '../hooks/useMedia.js';
import { useSheets } from '../context/SheetsContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/LangContext.jsx';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button, { IconButton } from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import CountUp from '../components/ui/CountUp.jsx';
import { ProgressRing } from '../components/ui/Progress.jsx';
import { PageSkeleton, Skeleton } from '../components/ui/Skeleton.jsx';
import { dueInfo, fmtDate, freqLabel, interestLabel, rupee, statusLabel } from '../lib/format.js';
import { printReceipt, printStatement } from '../lib/printDoc.js';

const ST = { paid: { icon: Check }, partial: { icon: CircleDot }, pending: { icon: Clock }, overdue: { icon: AlertTriangle } };

function Timeline({ rows, nextId }) {
  const { t } = useT();
  return (
    <ol className="sched-tl">
      {rows.map((r, i) => {
        const m = ST[r.status] || ST.pending;
        const left = (r.amount_due || 0) - (r.amount_paid || 0);
        return (
          <motion.li key={r.id ?? r.seq} className={`stl-item st-${r.status}${r.id === nextId ? ' is-next' : ''}`} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}>
            <span className="stl-dot"><m.icon size={14} strokeWidth={2.6} aria-hidden="true" /></span>
            <div className="stl-body">
              <div className="stl-main">
                <strong>{fmtDate(r.due_date, { year: true })}</strong>
                <span className="tnum stl-amt">{rupee(r.amount_due)}</span>
              </div>
              <div className="stl-sub">
                <span>#{r.seq} {'·'} {r.id === nextId && r.status !== 'overdue' ? <b className="next-tag">{t('ld.nextUp')}</b> : statusLabel(r.status)}{r.status === 'partial' ? ` · ${t('ld.partialPaid', { amt: rupee(r.amount_paid) })}` : ''}</span>
                {r.status !== 'paid' && left > 0 && <span className="tnum">{t('ld.left', { amt: rupee(left) })}</span>}
              </div>
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}

function ScheduleTable({ rows, nextId }) {
  const { t } = useT();
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>{t('ld.thNo')}</th><th>{t('ld.thDue')}</th><th className="r">{t('ld.thAmount')}</th><th className="r">{t('ld.thPaid')}</th><th className="r">{t('ld.thBalance')}</th><th>{t('ld.thStatus')}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id ?? r.seq} className={r.id === nextId ? 'is-next' : ''}>
              <td className="muted">{r.seq}</td>
              <td>{fmtDate(r.due_date, { year: true })}{r.id === nextId && r.status !== 'overdue' && <b className="next-tag">{t('ld.next')}</b>}</td>
              <td className="r tnum">{rupee(r.amount_due)}</td>
              <td className="r tnum">{rupee(r.amount_paid)}</td>
              <td className="r tnum">{rupee((r.amount_due || 0) - (r.amount_paid || 0))}</td>
              <td><Badge status={r.status} dot>{statusLabel(r.status)}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LoanDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { t, tn } = useT();
  const { user } = useAuth();
  const { bump } = useData();
  const mobile = useIsMobile();
  const { openPayment, openEditLoan } = useSheets();
  const { data: loan, error, reload } = useApi(`/loans/${id}`);
  const [delPay, setDelPay] = useState({ p: null, open: false });
  const [delLoan, setDelLoan] = useState(false);

  if (error && !loan) return (
    <div className="page"><EmptyState art="search" title={t('ld.notFound')} text={error.message} action={<Button to="/loans" variant="soft" icon={ArrowLeft}>{t('ld.backToLoans')}</Button>} /></div>
  );
  if (!loan) return (
    <PageSkeleton><Skeleton w={90} h={20} /><Skeleton w="55%" h={32} className="mt" /><Skeleton h={190} r={20} className="mt" /><Skeleton h={260} r={20} className="mt" /></PageSkeleton>
  );

  const closed = loan.status === 'closed';
  const installments = loan.installments || [];
  const payments = loan.payments || [];
  const pct = loan.progress_pct ?? (loan.total_repayable ? Math.round((loan.total_paid / loan.total_repayable) * 100) : 0);
  const interest = loan.total_interest ?? Math.max(0, (loan.total_repayable || 0) - (loan.principal || 0));
  const next = installments.find((i) => i.status !== 'paid');
  const endDate = loan.end_date || installments[installments.length - 1]?.due_date;
  const nextInfo = next ? dueInfo(next.due_date) : null;
  const fee = Number(loan.late_fee_accrued) || 0;
  const feePolicy = loan.late_fee_type === 'flat' ? t('ld.feeFlat', { amt: rupee(loan.late_fee_value) })
    : loan.late_fee_type === 'percent' ? t('ld.feePercent', { pct: loan.late_fee_value }) : t('ld.feeNone');

  const removePayment = async () => {
    try { await api(`/loans/${id}/payments/${delPay.p.id}`, { method: 'DELETE' }); toast.success(t('ld.payDeleted')); bump(); }
    catch (e) { toast.error(e.message); throw e; }
  };
  const removeLoan = async () => {
    try { await api(`/loans/${id}`, { method: 'DELETE' }); toast.success(t('ld.loanDeleted')); nav('/loans'); setTimeout(bump, 400); }
    catch (e) { toast.error(e.message); throw e; }
  };
  const doc = (fn) => { try { fn(); } catch (e) { toast.error(e.message); } };

  return (
    <Stagger className="page">
      <Rise><Link to="/loans" className="back-link"><ArrowLeft size={18} aria-hidden="true" />{t('ld.back')}</Link></Rise>

      <Rise className="page-head">
        <div className="detail-title">
          <h1 className="page-title">{loan.lender}</h1>
          <p className="page-sub">{t('ld.interestLine', { amt: rupee(loan.principal, { round: true }), rate: loan.interest_rate, type: interestLabel(loan.interest_type), freq: freqLabel(loan.frequency), n: loan.term_count })}</p>
        </div>
        <div className="head-actions">
          <Badge status={loan.status} dot>{statusLabel(loan.status)}</Badge>
          <IconButton icon={Pencil} label={t('ld.edit')} onClick={() => openEditLoan(loan)} />
        </div>
      </Rise>
      {loan.notes && <Rise><p className="note-quote">{loan.notes}</p></Rise>}

      <div className="detail-grid">
        <div className="col col-wide">
          <Rise>
            <Card className="detail-hero">
              <div className="detail-hero-top">
                <ProgressRing value={pct} size={mobile ? 112 : 132} stroke={12} tone={closed ? 'good' : 'brand'} label={t('dash.repaidAria', { n: pct })}>
                  <span className="ring-pct tnum">{pct}%</span><span className="ring-cap">{t('dash.repaid')}</span>
                </ProgressRing>
                <div className="detail-hero-main">
                  <span className="eyebrow">{closed ? t('ld.fullyRepaid') : t('ld.outstanding')}</span>
                  <strong className="detail-amt"><CountUp value={loan.outstanding} /></strong>
                  {nextInfo && !closed && <Badge tone={nextInfo.tone} dot>{nextInfo.text} {'·'} {rupee(next.amount_due - (next.amount_paid || 0))}</Badge>}
                </div>
              </div>
              <dl className="kv-grid">
                <div><dt>{t('ld.paidSoFar')}</dt><dd className="tnum">{rupee(loan.total_paid, { round: true })}</dd></div>
                <div><dt>{t('ld.totalInterest')}</dt><dd className="tnum">{rupee(interest, { round: true })}</dd></div>
                <div><dt>{t('ld.totalRepayable')}</dt><dd className="tnum">{rupee(loan.total_repayable, { round: true })}</dd></div>
              </dl>
              {fee > 0 && (
                <div className="fee-box" role="status">
                  <AlertTriangle size={18} aria-hidden="true" />
                  <div>
                    <div className="fee-row"><span>{t('ld.lateFeeAccrued')}</span><strong className="tnum">{rupee(fee)}</strong></div>
                    {!closed && <div className="fee-row"><span>{t('ld.withFees')}</span><strong className="tnum">{rupee(loan.outstanding_with_fees ?? loan.outstanding + fee)}</strong></div>}
                    <small>{t('ld.feeNote')}</small>
                  </div>
                </div>
              )}
              <div className="detail-actions">
                <Button icon={HandCoins} size="lg" block disabled={closed} onClick={() => openPayment({ loan })}>{closed ? t('ld.loanRepaid') : t('ld.recordPayment')}</Button>
                <Button icon={FileText} size="lg" variant="soft" block onClick={() => doc(() => printStatement(loan, user))}>{t('ld.statement')}</Button>
              </div>
            </Card>
          </Rise>

          <Rise>
            <Card pad={false} className="sched-card">
              <div className="pad"><CardHead title={t('ld.schedule')} sub={`${tn('ld.instCount', installments.length)} ${'·'} ${t('ld.nPaid', { n: loan.paid_count ?? installments.filter((i) => i.status === 'paid').length })}`} /></div>
              {installments.length === 0 ? <EmptyState compact art="activity" title={t('ld.noSchedule')} /> : mobile ? <div className="pad pad-t0"><Timeline rows={installments} nextId={next?.id} /></div> : <ScheduleTable rows={installments} nextId={next?.id} />}
            </Card>
          </Rise>
        </div>

        <div className="col">
          <Rise>
            <Card>
              <CardHead title={t('ld.terms')} />
              <dl className="kv-list">
                <div><dt>{t('ld.principal')}</dt><dd className="tnum">{rupee(loan.principal)}</dd></div>
                <div><dt>{t('ld.interest')}</dt><dd>{loan.interest_rate}% {interestLabel(loan.interest_type)}</dd></div>
                <div><dt>{t('ld.repayment')}</dt><dd>{t('ld.repaymentVal', { n: loan.term_count, freq: freqLabel(loan.frequency) })}</dd></div>
                <div><dt>{t('ld.started')}</dt><dd>{fmtDate(loan.start_date, { year: true })}</dd></div>
                <div><dt>{t('ld.ends')}</dt><dd>{fmtDate(endDate, { year: true })}</dd></div>
                <div><dt>{t('ld.lateFeePolicy')}</dt><dd>{feePolicy}</dd></div>
                {loan.lender_phone && (
                  <div><dt>{t('ld.lenderPhone')}</dt><dd><a className="phone-link" href={`tel:${String(loan.lender_phone).replace(/[^\d+]/g, '')}`}><Phone size={14} aria-hidden="true" />{loan.lender_phone}</a></dd></div>
                )}
              </dl>
            </Card>
          </Rise>

          <Rise>
            <Card>
              <CardHead title={t('ld.history')} sub={payments.length ? tn('ld.payCount', payments.length) : undefined} />
              {payments.length === 0 ? (
                <EmptyState compact art="activity" title={t('ld.noPayments')} text={t('ld.noPaymentsText')} />
              ) : (
                <ul className="pay-list">
                  <AnimatePresence initial={false}>
                    {payments.map((p) => (
                      <motion.li key={p.id} layout exit={{ opacity: 0, height: 0 }} className="pay-row">
                        <span className="pay-ic"><Check size={16} strokeWidth={2.8} aria-hidden="true" /></span>
                        <span className="pay-text"><strong className="tnum">{rupee(p.amount)}</strong><small>{fmtDate(p.paid_on, { year: true })}{p.note ? ` · ${p.note}` : ''}</small></span>
                        <IconButton icon={Receipt} size={18} label={t('ld.receiptAria', { amt: rupee(p.amount) })} onClick={() => doc(() => printReceipt(loan, p, user))} />
                        <IconButton icon={Trash2} size={18} label={t('ld.deletePayAria', { amt: rupee(p.amount) })} className="icon-btn-danger" onClick={() => setDelPay({ p, open: true })} />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </Card>
          </Rise>

          <Rise><Button variant="ghost-danger" icon={Trash2} block onClick={() => setDelLoan(true)}>{t('ld.deleteLoan')}</Button></Rise>
        </div>
      </div>

      <ConfirmDialog open={delPay.open} onClose={() => setDelPay((s) => ({ ...s, open: false }))} title={t('ld.delPayTitle')} message={delPay.p ? t('ld.delPayMsg', { amt: rupee(delPay.p.amount), date: fmtDate(delPay.p.paid_on, { year: true }) }) : ''} onConfirm={removePayment} />
      <ConfirmDialog open={delLoan} onClose={() => setDelLoan(false)} title={t('ld.delLoanTitle', { name: loan.lender })} message={t('ld.delLoanMsg')} confirmLabel={t('ld.delLoanBtn')} onConfirm={removeLoan} />
    </Stagger>
  );
}
