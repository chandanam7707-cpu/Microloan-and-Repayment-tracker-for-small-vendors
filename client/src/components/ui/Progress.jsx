import { useId } from 'react';
import { motion } from 'framer-motion';

const clamp = (v) => Math.max(0, Math.min(100, Number(v) || 0));

export function ProgressRing({ value = 0, size = 120, stroke = 12, children, tone = 'brand', light = false, label }) {
  const id = useId();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = clamp(value) / 100;
  return (
    <div className={`ring ring-${tone}${light ? ' ring-light' : ''}`} style={{ width: size, height: size }} role="img" aria-label={label || `${Math.round(v * 100)} percent`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--ring-from)" />
            <stop offset="100%" stopColor="var(--ring-to)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ring-track)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

export function ProgressBar({ value = 0, tone = 'brand', thin, label, delay = 0.1 }) {
  return (
    <div className={`pbar pbar-${tone}${thin ? ' pbar-thin' : ''}`} role="progressbar" aria-valuenow={Math.round(clamp(value))} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <motion.i
        initial={{ width: 0 }} animate={{ width: `${clamp(value)}%` }}
        transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay }}
      />
    </div>
  );
}
