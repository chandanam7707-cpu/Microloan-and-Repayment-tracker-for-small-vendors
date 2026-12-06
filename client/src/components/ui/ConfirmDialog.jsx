import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import Sheet from './Sheet.jsx';
import Button from './Button.jsx';
import { useT } from '../../i18n/LangContext.jsx';

export default function ConfirmDialog({ open, title, message, confirmLabel, tone = 'danger', onConfirm, onClose }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } catch { /* caller shows toast */ } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={busy ? undefined : onClose} variant="dialog" size="sm" initialFocus={false}>
      <div className="confirm">
        <span className={`confirm-ic tone-${tone}`}><AlertTriangle size={26} aria-hidden="true" /></span>
        <h2 className="confirm-title">{title}</h2>
        <p className="confirm-msg">{message}</p>
        <div className="confirm-actions">
          <Button variant="soft" onClick={onClose} disabled={busy} data-autofocus>{t('common.cancel')}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={go} loading={busy}>{confirmLabel ?? t('common.delete')}</Button>
        </div>
      </div>
    </Sheet>
  );
}
