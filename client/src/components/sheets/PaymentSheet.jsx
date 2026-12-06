import { useEffect, useMemo, useState } from 'react';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { AmountInput, Field, Input, Select } from '../ui/Field.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import { api } from '../../api.js';
import { useApi } from '../../hooks/useApi.js';
import { useData } from '../../hooks/useData.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useT } from '../../i18n/LangContext.jsx';
import { fmtDate, money, rupee, today } from '../../lib/format.js';

export default function PaymentSheet({ open, onClose, loan: given, loanId }) {
  const toast = useToast();
  const { t } = useT();
  const { bump } = useData();
  const needPicker = !given;
  const { data: loans } = useApi(open && needPicker ? '/loans' : null, { optional: true });
  const active = useMemo(() => (loans || []).filter((l) => l.status !== 'closed' && l.outstanding > 0), [loans]);
  const [pick, setPick] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { if (open) { setAmount(''); setDate(today()); setNote(''); setErr(''); setBusy(false); setPick(String(loanId || '')); } }, [open, loanId]);
  useEffect(() => { if (open && needPicker && !pick && active.length) setPick(String(active[0].id)); }, [open, needPicker, pick, active]);

  const loan = given || active.find((l) => String(l.id) === pick);
  const out = Number(loan?.outstanding) || 0;
  const next = Number(loan?.next_due?.amount) || 0;

  async function submit(e) {
    e.preventDefault();
    const n = Number(amount);
    if (!loan) { setErr(t('ps.errPick')); return; }
    if (!(n > 0)) { setErr(t('ps.errAmount')); return; }
    if (n > out + 0.005) { setErr(t('ps.errMore', { amt: rupee(out) })); return; }
    setBusy(true); setErr('');
    try {
      await api(`/loans/${loan.id}/payments`, { method: 'POST', body: { amount: n, paid_on: date, note: note.trim() || null } });
      toast.success(t('ps.recorded', { amt: rupee(n) }));
      bump(); onClose();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  const noLoans = needPicker && loans && active.length === 0;
  return (
    <Sheet open={open} onClose={onClose} title={t('ps.title')} subtitle={loan ? t('ps.subtitle', { lender: loan.lender, amt: rupee(out) }) : undefined}
      footer={!noLoans && <Button type="submit" form="pay-form" block size="lg" loading={busy}>{t('ps.title')}</Button>}>
      {noLoans ? (
        <EmptyState compact art="loans" title={t('ps.nothingTitle')} text={t('ps.nothingText')} />
      ) : (
        <form id="pay-form" className="form" onSubmit={submit}>
          {needPicker && (
            <Field label={t('ps.loan')}>{(id) => (
              <Select id={id} value={pick} onChange={(e) => setPick(e.target.value)}>
                {active.map((l) => <option key={l.id} value={l.id}>{l.lender} — {t('ps.left', { amt: rupee(l.outstanding) })}</option>)}
              </Select>
            )}</Field>
          )}
          <div className="amount-block">
            <span className="field-label">{t('ps.amountPaid')}</span>
            <AmountInput value={amount} onChange={setAmount} data-autofocus />
            {loan && (
              <div className="quick-amts">
                {next > 0 && <button type="button" className="chip chip-brand" onClick={() => setAmount(String(next))}>{t('ps.nextDue')} {'₹'}{money(next)}{loan.next_due?.due_date ? ` · ${fmtDate(loan.next_due.due_date)}` : ''}</button>}
                {out > 0 && out !== next && <button type="button" className="chip" onClick={() => setAmount(String(out))}>{t('ps.full')} {'₹'}{money(out)}</button>}
              </div>
            )}
          </div>
          <div className="form-row">
            <Field label={t('ps.paidOn')}>{(id) => <Input id={id} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />}</Field>
            <Field label={t('ps.note')}>{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('ps.notePh')} maxLength={120} />}</Field>
          </div>
          {err && <p className="form-err" role="alert">{err}</p>}
        </form>
      )}
    </Sheet>
  );
}
