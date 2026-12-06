import { useId, useRef } from 'react';
import { motion } from 'framer-motion';

/** Animated pill segmented control. options: [{ value, label, icon?, count? }] */
export default function Segmented({ options, value, onChange, size = 'md', label, block = true, className = '' }) {
  const id = useId();
  const ref = useRef(null);
  const onKey = (e) => {
    const i = options.findIndex((o) => o.value === value);
    let n = i;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % options.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + options.length) % options.length;
    else return;
    e.preventDefault();
    onChange(options[n].value);
    ref.current?.querySelectorAll('button')[n]?.focus();
  };
  return (
    <div ref={ref} className={`seg seg-${size}${block ? ' seg-block' : ''} ${className}`} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={`seg-item${on ? ' on' : ''}${o.tone ? ' tone-' + o.tone : ''}`} onClick={() => onChange(o.value)}>
            {on && <motion.span layoutId={`seg-${id}`} className={`seg-pill${o.tone ? ' tone-' + o.tone : ''}`} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="seg-label">
              {Icon && <Icon size={16} aria-hidden="true" />}
              {o.label}
              {o.count != null && <em className="seg-count">{o.count}</em>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
