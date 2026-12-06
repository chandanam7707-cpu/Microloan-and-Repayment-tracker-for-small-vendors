import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

/** variants: primary | soft | ghost | outline | danger ; sizes: md | sm | lg */
export default function Button({ variant = 'primary', size = 'md', loading, icon: Icon, to, block, className = '', children, disabled, type = 'button', ...rest }) {
  const cls = `btn btn-${variant} btn-${size}${block ? ' btn-block' : ''}${className ? ' ' + className : ''}`;
  const inner = (
    <>
      {loading ? <Loader2 size={18} className="spin" aria-hidden="true" /> : Icon ? <Icon size={size === 'sm' ? 16 : 18} aria-hidden="true" /> : null}
      {children != null && <span>{children}</span>}
    </>
  );
  if (to) return <Link to={to} className={cls} {...rest}>{inner}</Link>;
  return <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{inner}</button>;
}

export function IconButton({ icon: Icon, label, size = 20, className = '', ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <Icon size={size} aria-hidden="true" />
    </button>
  );
}
