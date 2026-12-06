import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Landmark, Percent, Phone } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import Segmented from '../ui/Segmented.jsx';
import CountUp from '../ui/CountUp.jsx';
import { AmountInput, Field, Input, TextArea } from '../ui/Field.jsx';
import { api } from '../../api.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { useData } from '../../hooks/useData.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useT } from '../../i18n/LangContext.jsx';
import LateFeeFields, { feeBody, feeError } from './LateFeeFields.jsx';
import { fmtDate, rupee, today, unitLabel } from '../../lib/format.js';
import { localPreview } from '../../lib/schedule.js';

const BLANK = { lender: '', principal: '', interest_rate: '10', interest_type: 'flat', term_count: '10', frequency: 'weekly', start_date: today(), notes: '', lender_phone: '' };
const BLANK_FEE = { type: 'none', value: '' };

export default function LoanSheet({ open, onClose }) {
  const nav = useNavigate();
  const toast = useToast();
  const { t } = useT();
  const { bump } = useData();
  const [f, setF] = useState(BLANK);
  const [fee, setFee] = useState(BLANK_FEE);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(null);
  const [pvBusy, setPvBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target?.value ?? e }));

  useEffect(() => { if (open) { setF({ ...BLANK, start_date: today() }); setFee(BLANK_FEE); setErr(''); setPreview(null); } }, [open]);

  const body = useMemo(() => ({
    principal: Number(f.principal), interest_rate: Number(f.interest_rate) || 0, interest_type: f.interest_type,
    term_count: Math.floor(Number(f.term_count)), frequency: f.frequency, start_date: f.start_date,
  }), [f.principal, f.interest_rate, f.interest_type, f.term_count, f.frequency, f.start_date]);
  const valid = body.principal > 0 && body.term_count > 0 && body.term_count <= 1000 && !!body.start_date;
  const debounced = useDebounced(body, 350);
  const dValid = debounced.principal > 0 && debounced.term_count > 0 && debounced.term_count <= 1000 && !!debounced.start_date;

  useEffect(() => {
    if (!open) return undefined;
    if (!dValid) { setPreview(null); return undefined; }
    let cancelled = false;
    setPvBusy(true);
    api('/loans/preview', { method: 'POST', body: { ...debounced, lender: f.lender || 'Preview' } })
      .catch(() => localPreview(debounced))
      .then((p) => { if (!cancelled) setPreview(p); })
      .finally(() => { if (!cancelled) setPvBusy(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, debounced, dValid]);

  async function submit(e) {
    e.preventDefault();
    if (!f.lender.trim()) { setErr(t('ls.errLender')); return; }
    if (!valid) { setErr(t('ls.errFill')); return; }
    const fe = feeError(fee, t); if (fe) { setErr(fe); return; }
    setBusy(true); setErr('');
    try {
      const loan = await api('/loans', { method: 'POST', body: { ...body, lender: f.lender.trim(), ...(f.notes.trim() && { notes: f.notes.trim() }), ...(f.lender_phone.trim() && { lender_phone: f.lender_phone.trim() }), ...feeBody(fee) } });
      toast.success(t('ls.added'));
      bump(); onClose();
      if (loan?.id) nav(`/loans/${loan.id}`);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  const unit = unitLabel(f.frequency);
  const rows = preview?.schedule || [];
  return (
    <Sheet open={open} onClose={onClose} title={t('ls.title')} size="lg"
      footer={<Button type="submit" form="loan-form" block size="lg" loading={busy}>{t('ls.addBtn')}</Button>}>
      <div className="loan-sheet-grid">
        <form id="loan-form" className="form" onSubmit={submit}>
          <Field label={t('ls.lender')}>{(id) => <Input id={id} icon={Landmark} value={f.lender} onChange={set('lender')} placeholder={t('ls.lenderPh')} required data-autofocus />}</Field>
          <Field label={t('ls.phone')}>{(id) => <Input id={id} icon={Phone} type="tel" inputMode="tel" value={f.lender_phone} onChange={set('lender_phone')} placeholder={t('ls.phonePh')} maxLength={30} />}</Field>
          <div className="amount-block">
            <span className="field-label">{t('ls.amount')}</span>
            <AmountInput value={f.principal} onChange={(v) => setF((s) => ({ ...s, principal: v }))} aria-label={t('ls.amount')} />
          </div>
          <div className="form-row">
            <Field label={t('ls.interestPct')} hint={f.interest_type === 'flat' ? t('ls.hintFlat') : t('ls.hintReducing')}>{(id) => <Input id={id} icon={Percent} type="number" inputMode="decimal" min="0" step="any" value={f.interest_rate} onChange={set('interest_rate')} />}</Field>
            <Field label={t('ls.installments')} hint={t('ls.hintCount', { unit })}>{(id) => <Input id={id} type="number" inputMode="numeric" min="1" max="1000" step="1" value={f.term_count} onChange={set('term_count')} />}</Field>
          </div>
          <div className="field"><span className="field-label">{t('ls.interestType')}</span>
            <Segmented label={t('ls.interestType')} size="sm" value={f.interest_type} onChange={set('interest_type')} options={[{ value: 'flat', label: t('int.flat') }, { value: 'reducing', label: t('int.reducing') }]} /></div>
          <div className="field"><span className="field-label">{t('ls.payEvery')}</span>
            <Segmented label={t('ls.payEvery')} size="sm" value={f.frequency} onChange={set('frequency')} options={[{ value: 'daily', label: t('freq.day') }, { value: 'weekly', label: t('freq.week') }, { value: 'monthly', label: t('freq.month') }]} /></div>
          <Field label={t('ls.startDate')}>{(id) => <Input id={id} icon={CalendarClock} type="date" value={f.start_date} onChange={set('start_date')} />}</Field>
          <LateFeeFields value={fee} onChange={setFee} />
          <Field label={t('ls.notes')}>{(id) => <TextArea id={id} value={f.notes} onChange={set('notes')} placeholder={t('ls.notesPh')} maxLength={300} />}</Field>
          {err && <p className="form-err" role="alert">{err}</p>}
        </form>

        <aside className="preview" aria-label={t('ls.previewAria')} aria-live="polite">
          <div className="preview-head"><span className="eyebrow">{t('ls.preview')}</span>{pvBusy && <i className="pulse-dot" aria-label={t('ls.updating')} />}</div>
          <AnimatePresence mode="wait" initial={false}>
            {preview ? (
              <motion.div key="p" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <div className="preview-main">
                  <span className="preview-label">{t('ls.youPay', { unit })}</span>
                  <strong className="preview-amt"><CountUp value={preview.installment_amount} duration={500} format={(v) => rupee(v, { round: false })} /></strong>
                </div>
                <dl className="preview-stats">
                  <div><dt>{t('ls.totalRepayable')}</dt><dd className="tnum">{rupee(preview.total_repayable, { round: true })}</dd></div>
                  <div><dt>{t('ls.totalInterest')}</dt><dd className="tnum">{rupee(preview.total_interest, { round: true })}</dd></div>
                  <div><dt>{t('ls.endsOn')}</dt><dd>{fmtDate(preview.end_date, { year: true })}</dd></div>
                </dl>
                <ol className="mini-sched">
                  {rows.slice(0, 4).map((r) => (
                    <li key={r.seq}><span className="ms-seq">{r.seq}</span><span>{fmtDate(r.due_date)}</span><span className="tnum">{rupee(r.amount_due)}</span></li>
                  ))}
                  {rows.length > 5 && <li className="ms-more">{t('ls.more', { n: rows.length - 5 })}</li>}
                  {rows.length > 4 && (
                    <li><span className="ms-seq">{rows[rows.length - 1].seq}</span><span>{fmtDate(rows[rows.length - 1].due_date)}</span><span className="tnum">{rupee(rows[rows.length - 1].amount_due)}</span></li>
                  )}
                </ol>
              </motion.div>
            ) : (
              <motion.p key="e" className="preview-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{t('ls.previewEmpty')}</motion.p>
            )}
          </AnimatePresence>
        </aside>
      </div>
    </Sheet>
  );
}
