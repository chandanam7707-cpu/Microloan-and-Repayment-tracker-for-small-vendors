import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const easeOut = (t) => 1 - Math.pow(1 - t, 4);

/** Animates from the previous value to `value`. Jumps instantly with reduced motion. */
export function useCountUp(value, { duration = 1100, delay = 0 } = {}) {
  const reduce = useReducedMotion();
  const target = Number(value) || 0;
  const [shown, setShown] = useState(reduce ? target : 0);
  const from = useRef(reduce ? target : 0);

  useEffect(() => {
    if (reduce) { setShown(target); from.current = target; return undefined; }
    const start = from.current;
    if (start === target) { setShown(target); return undefined; }
    let raf; let t0 = null;
    const timer = setTimeout(() => {
      const step = (ts) => {
        if (t0 == null) t0 = ts;
        const p = Math.min(1, (ts - t0) / duration);
        const v = start + (target - start) * easeOut(p);
        setShown(v); from.current = v;
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  }, [target, duration, delay, reduce]);

  return shown;
}
