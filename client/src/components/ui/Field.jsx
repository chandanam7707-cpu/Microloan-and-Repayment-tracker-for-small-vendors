import { forwardRef, useId } from 'react';

export function Field({ label, hint, error, children, className = '' }) {
  const id = useId();
  const child = typeof children === 'function' ? children(id) : children;
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label htmlFor={id} className="field-label">{label}</label>}
      {child}
      {error ? <p className="field-msg field-err" role="alert">{error}</p> : hint ? <p className="field-msg">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ icon: Icon, right, className = '', ...rest }, ref) {
  return (
    <div className={`input-wrap ${Icon ? 'has-icon' : ''} ${right ? 'has-right' : ''}`}>
      {Icon && <Icon size={18} className="input-ic" aria-hidden="true" />}
      <input ref={ref} className={`input ${className}`} {...rest} />
      {right && <div className="input-right">{right}</div>}
    </div>
  );
});

export function Select({ children, className = '', ...rest }) {
  return (
    <div className="input-wrap select-wrap">
      <select className={`input ${className}`} {...rest}>{children}</select>
      <svg className="select-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </div>
  );
}

export function TextArea({ className = '', ...rest }) {
  return <textarea className={`input textarea ${className}`} rows={3} {...rest} />;
}

/** Big numeric amount input (decimal keyboard on phones). */
export const AmountInput = forwardRef(function AmountInput({ value, onChange, id, autoFocus, 'aria-label': aria = 'Amount', ...rest }, ref) {
  const handle = (e) => {
    let v = e.target.value.replace(/[^0-9.]/g, '');
    const i = v.indexOf('.');
    if (i !== -1) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '').slice(0, 2);
    onChange(v);
  };
  return (
    <div className="amount">
      <span className="amount-cur" aria-hidden="true">{'₹'}</span>
      <input ref={ref} id={id} className="amount-input tnum" inputMode="decimal" autoComplete="off" placeholder="0" value={value} onChange={handle} autoFocus={autoFocus} aria-label={aria} {...rest} />
    </div>
  );
});

export function Chips({ options, value, onChange, label }) {
  return (
    <div className="chips" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const val = o.value ?? o;
        const on = value === val;
        return (
          <button key={val} type="button" role="radio" aria-checked={on} className={`chip${on ? ' on' : ''}`} onClick={() => onChange(on && o.toggle ? '' : val)}>
            {o.icon && <o.icon size={15} aria-hidden="true" />}{o.label ?? o}
          </button>
        );
      })}
    </div>
  );
}
