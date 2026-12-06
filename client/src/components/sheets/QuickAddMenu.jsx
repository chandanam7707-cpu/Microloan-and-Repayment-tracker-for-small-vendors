import { ArrowDownLeft, ArrowUpRight, ChevronRight, HandCoins, Landmark } from 'lucide-react';
import { motion } from 'framer-motion';
import Sheet from '../ui/Sheet.jsx';
import { useT } from '../../i18n/LangContext.jsx';

const OPTIONS = [
  { kind: 'sale', title: 'qa.saleT', text: 'qa.saleD', icon: ArrowDownLeft, tone: 'good' },
  { kind: 'expense', title: 'qa.expT', text: 'qa.expD', icon: ArrowUpRight, tone: 'bad' },
  { kind: 'payment', title: 'qa.payT', text: 'qa.payD', icon: HandCoins, tone: 'brand' },
  { kind: 'loan', title: 'qa.loanT', text: 'qa.loanD', icon: Landmark, tone: 'warn' },
];

export default function QuickAddMenu({ open, onClose, onPick }) {
  const { t } = useT();
  return (
    <Sheet open={open} onClose={onClose} title={t('qa.title')} subtitle={t('qa.subtitle')}>
      <ul className="qa-list">
        {OPTIONS.map((o, i) => (
          <motion.li key={o.kind} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 + i * 0.05, type: 'spring', stiffness: 320, damping: 28 }}>
            <button type="button" className="qa-item" onClick={() => onPick(o.kind)}>
              <span className={`qa-ic tone-${o.tone}`}><o.icon size={22} aria-hidden="true" /></span>
              <span className="qa-text"><strong>{t(o.title)}</strong><small>{t(o.text)}</small></span>
              <ChevronRight size={18} className="qa-chev" aria-hidden="true" />
            </button>
          </motion.li>
        ))}
      </ul>
    </Sheet>
  );
}
