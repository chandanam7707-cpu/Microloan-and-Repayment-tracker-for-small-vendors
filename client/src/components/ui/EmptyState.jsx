import { motion } from 'framer-motion';

const Art = {
  loans: (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="70" ry="9" fill="var(--ill-shadow)" />
      <rect x="44" y="40" width="112" height="78" rx="14" fill="var(--ill-1)" />
      <rect x="44" y="40" width="112" height="22" rx="11" fill="var(--ill-2)" />
      <rect x="58" y="76" width="44" height="7" rx="3.5" fill="var(--ill-line)" />
      <rect x="58" y="90" width="70" height="7" rx="3.5" fill="var(--ill-line)" />
      <circle cx="140" cy="94" r="17" fill="var(--ill-accent)" />
      <text x="140" y="101" textAnchor="middle" fontSize="20" fontWeight="800" fill="var(--ill-accent-ink)">{'₹'}</text>
      <circle cx="62" cy="26" r="5" fill="var(--ill-accent)" opacity=".7" /><circle cx="162" cy="30" r="3.5" fill="var(--ill-2)" /><circle cx="30" cy="70" r="3" fill="var(--ill-2)" />
    </svg>
  ),
  cash: (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="70" ry="9" fill="var(--ill-shadow)" />
      <rect x="40" y="76" width="22" height="46" rx="6" fill="var(--ill-2)" />
      <rect x="72" y="56" width="22" height="66" rx="6" fill="var(--ill-1)" />
      <rect x="104" y="36" width="22" height="86" rx="6" fill="var(--ill-2)" />
      <rect x="136" y="62" width="22" height="60" rx="6" fill="var(--ill-1)" />
      <path d="M40 58 L78 40 L108 24 L158 36" fill="none" stroke="var(--ill-accent)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="158" cy="36" r="6" fill="var(--ill-accent)" />
    </svg>
  ),
  activity: (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="70" ry="9" fill="var(--ill-shadow)" />
      {[34, 64, 94].map((y, i) => (
        <g key={y}>
          <circle cx="54" cy={y + 8} r="9" fill={i === 1 ? 'var(--ill-accent)' : 'var(--ill-2)'} />
          <rect x="74" y={y} width={80 - i * 14} height="8" rx="4" fill="var(--ill-1)" />
          <rect x="74" y={y + 13} width={52 - i * 6} height="6" rx="3" fill="var(--ill-line)" />
        </g>
      ))}
    </svg>
  ),
  search: (
    <svg viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="128" rx="70" ry="9" fill="var(--ill-shadow)" />
      <circle cx="92" cy="68" r="34" fill="var(--ill-1)" stroke="var(--ill-2)" strokeWidth="9" />
      <path d="M118 94 L148 122" stroke="var(--ill-accent)" strokeWidth="11" strokeLinecap="round" />
      <path d="M78 68h28" stroke="var(--ill-line)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  ),
};

export default function EmptyState({ art = 'loans', title, text, action, compact }) {
  return (
    <motion.div className={`empty${compact ? ' empty-compact' : ''}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
      <motion.div className="empty-art" animate={{ y: [0, -5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>{Art[art] || Art.loans}</motion.div>
      <h3 className="empty-title">{title}</h3>
      {text && <p className="empty-text">{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </motion.div>
  );
}
