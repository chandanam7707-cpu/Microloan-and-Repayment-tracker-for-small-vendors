import Segmented from '../ui/Segmented.jsx';
import { Field, Input } from '../ui/Field.jsx';
import { useT } from '../../i18n/LangContext.jsx';

/** Body fields for the API from the form state { type, value }. */
export const feeBody = (fee) => (fee.type === 'none' ? { late_fee_type: 'none' } : { late_fee_type: fee.type, late_fee_value: Number(fee.value) });
/** Returns an error message, or '' when the fee is fine. */
export const feeError = (fee, t) => (fee.type !== 'none' && !(Number(fee.value) > 0) ? t('ls.errFee') : '');

/** Late-fee policy picker: none | flat rupees | percent of the unpaid installment. */
export default function LateFeeFields({ value, onChange }) {
  const { t } = useT();
  return (
    <div className="field">
      <span className="field-label">{t('ls.feeTitle')}</span>
      <Segmented label={t('ls.feeTitle')} size="sm" value={value.type} onChange={(type) => onChange({ ...value, type })} options={[
        { value: 'none', label: t('ls.feeNone') },
        { value: 'flat', label: t('ls.feeFlat') },
        { value: 'percent', label: t('ls.feePct') },
      ]} />
      {value.type !== 'none' && (
        <Field label={value.type === 'flat' ? t('ls.feeValueFlat') : t('ls.feeValuePct')} hint={t('ls.feeHint')} className="fee-value">
          {(id) => <Input id={id} type="number" inputMode="decimal" min="0" max={value.type === 'percent' ? 100 : undefined} step="any" value={value.value} onChange={(e) => onChange({ ...value, value: e.target.value })} />}
        </Field>
      )}
    </div>
  );
}
