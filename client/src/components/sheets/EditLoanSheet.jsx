import { useEffect, useState } from 'react';
import { Landmark, Phone } from 'lucide-react';
import Sheet from '../ui/Sheet.jsx';
import Button from '../ui/Button.jsx';
import { Field, Input, TextArea } from '../ui/Field.jsx';
import LateFeeFields, { feeBody, feeError } from './LateFeeFields.jsx';
import { api } from '../../api.js';
import { useData } from '../../hooks/useData.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useT } from '../../i18n/LangContext.jsx';

export default function EditLoanSheet({ open, onClose, loan }) {
  const toast = useToast();
  const { t } = useT();
  const { bump } = useData();
  const [lender, setLender] = useState('');
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [fee, setFee] = useState({ type: 'none', value: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open && loan) {
      setLender(loan.lender || ''); setNotes(loan.notes || ''); setPhone(loan.lender_phone || '');
      setFee({ type: loan.late_fee_type || 'none', value: loan.late_fee_value ? String(loan.late_fee_value) : '' });
      setErr('');
    }
  }, [open, loan]);

  async function submit(e) {
    e.preventDefault();
    if (!lender.trim()) { setErr(t('el.errLender')); return; }
    const fe = feeError(fee, t); if (fe) { setErr(fe); return; }
    setBusy(true); setErr('');
    try {
      await api(`/loans/${loan.id}`, { method: 'PATCH', body: { lender: lender.trim(), notes: notes.trim(), lender_phone: phone.trim(), ...feeBody(fee) } });
      toast.success(t('el.updated')); bump(); onClose();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('el.title')} footer={<Button type="submit" form="edit-loan-form" block size="lg" loading={busy}>{t('common.save')}</Button>}>
      <form id="edit-loan-form" className="form" onSubmit={submit}>
        <Field label={t('ls.lender')}>{(id) => <Input id={id} icon={Landmark} value={lender} onChange={(e) => setLender(e.target.value)} required data-autofocus />}</Field>
        <Field label={t('ls.phone')}>{(id) => <Input id={id} icon={Phone} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('ls.phonePh')} maxLength={30} />}</Field>
        <LateFeeFields value={fee} onChange={setFee} />
        <Field label={t('el.notes')}>{(id) => <TextArea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder={t('ls.notesPh')} maxLength={300} />}</Field>
        {err && <p className="form-err" role="alert">{err}</p>}
      </form>
    </Sheet>
  );
}
