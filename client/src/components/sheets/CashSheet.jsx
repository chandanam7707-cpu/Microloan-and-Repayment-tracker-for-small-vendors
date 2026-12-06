import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ShoppingBag, Package, Truck, Home, Utensils, Layers, Trash2 } from 'lucide-react';
import Sheet from '../ui/Sheet.jsx';
import Segmented from '../ui/Segmented.jsx';
import Button from '../ui/Button.jsx';
import { AmountInput, Chips, Field, Input } from '../ui/Field.jsx';
import { api } from '../../api.js';
import { today } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useData } from '../../hooks/useData.js';

export const CATEGORIES = [
  { value: 'sales', label: 'Sales', icon: ShoppingBag },
  { value: 'stock', label: 'Stock', icon: Package },
  { value: 'transport', label: 'Transport', icon: Truck },
  { value: 'rent', label: 'Rent', icon: Home },
  { value: 'food', label: 'Food', icon: Utensils },
  { value: 'other', label: 'Other', icon: Layers },
];
const DEFAULT_CAT = { income: 'sales', expense: 'stock' };

export default function CashSheet({ open, onClose, entry, defaultType = 'income' }) {
  const toast = useToast();
  const { bump } = useData();
  const editing = !!entry;
  const [type, setType] = useState(defaultType);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(DEFAULT_CAT[defaultType]);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setErr(''); setBusy(false);
    if (entry) {
      setType(entry.type); setAmount(String(entry.amount ?? '')); setCategory(entry.category || ''); setDate(entry.date || today()); setNote(entry.note || '');
    } else {
      setType(defaultType); setAmount(''); setCategory(DEFAULT_CAT[defaultType]); setDate(today()); setNote('');
    }
  }, [open, entry, defaultType]);

  const switchType = (t) => {
    setType(t);
    if (!category || category === DEFAULT_CAT[type]) setCategory(DEFAULT_CAT[t]);
  };

  async function submit(e) {
    e?.preventDefault();
    const n = Number(amount);
    if (!(n > 0)) { setErr('Enter an amount greater than zero'); return; }
    setBusy(true); setErr('');
    try {
      const body = { type, category: category || null, amount: n, date, note: note.trim() || null };
      if (editing) await api(`/cash/${entry.id}`, { method: 'PATCH', body });
      else await api('/cash', { method: 'POST', body });
      toast.success(editing ? 'Entry updated' : type === 'income' ? 'Sale logged' : 'Expense logged');
      bump(); onClose();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    try { await api(`/cash/${entry.id}`, { method: 'DELETE' }); toast.success('Entry deleted'); bump(); onClose(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  return (
    <Sheet
      open={open} onClose={onClose} title={editing ? 'Edit entry' : type === 'income' ? 'Log a sale' : 'Log an expense'}
      footer={(
        <div className="foot-row">
          {editing && <Button variant="soft" icon={Trash2} onClick={remove} disabled={busy} className="btn-danger-soft" aria-label="Delete entry" />}
          <Button type="submit" form="cash-form" block loading={busy} size="lg">{editing ? 'Save changes' : type === 'income' ? 'Add sale' : 'Add expense'}</Button>
        </div>
      )}
    >
      <form id="cash-form" className="form" onSubmit={submit}>
        <Segmented label="Entry type" value={type} onChange={switchType} options={[
          { value: 'income', label: 'Sale', icon: ArrowDownLeft, tone: 'good' },
          { value: 'expense', label: 'Expense', icon: ArrowUpRight, tone: 'bad' },
        ]} />
        <div className="amount-block">
          <span className="field-label">Amount</span>
          <AmountInput value={amount} onChange={setAmount} data-autofocus />
        </div>
        <div className="field">
          <span className="field-label">Category</span>
          <Chips label="Category" options={CATEGORIES} value={category} onChange={setCategory} />
        </div>
        <div className="form-row">
          <Field label="Date">{(id) => <Input id={id} type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />}</Field>
          <Field label="Note (optional)">{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Morning market" maxLength={120} />}</Field>
        </div>
        {err && <p className="form-err" role="alert">{err}</p>}
      </form>
    </Sheet>
  );
}
