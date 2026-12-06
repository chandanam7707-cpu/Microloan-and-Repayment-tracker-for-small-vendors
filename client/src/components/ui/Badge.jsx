const TONES = { paid: 'good', partial: 'warn', pending: 'neutral', overdue: 'bad', active: 'brand', closed: 'neutral', low: 'good', medium: 'warn', high: 'bad', green: 'good', amber: 'warn', red: 'bad' };

export default function Badge({ tone, status, dot, icon: Icon, children, className = '' }) {
  const t = tone || TONES[status] || 'neutral';
  return (
    <span className={`badge badge-${t} ${className}`}>
      {dot && <i className="badge-dot" aria-hidden="true" />}
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children ?? status}
    </span>
  );
}
