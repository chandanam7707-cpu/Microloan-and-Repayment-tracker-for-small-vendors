import { useCountUp } from '../../hooks/useCountUp.js';
import { rupee } from '../../lib/format.js';

export default function CountUp({ value, format = (v) => rupee(v, { round: true }), duration, delay, className = '' }) {
  const v = useCountUp(value, { duration, delay });
  return <span className={`tnum ${className}`} aria-label={format(Number(value) || 0)}><span aria-hidden="true">{format(v)}</span></span>;
}

/** Static formatted money with tabular figures. */
export function Money({ value, signed, round, className = '' }) {
  const v = Number(value) || 0;
  const s = rupee(v, { round });
  return <span className={`tnum ${className}`}>{signed && v > 0 ? '+' : ''}{s}</span>;
}
