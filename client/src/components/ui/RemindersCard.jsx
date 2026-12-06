import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, BellRing, CalendarClock, ChevronRight, Phone } from 'lucide-react';
import { Card, CardHead } from './Card.jsx';
import Badge from './Badge.jsx';
import { dueInfo, fmtDate, rupee } from '../../lib/format.js';
import { useT } from '../../i18n/LangContext.jsx';

const TOP = 4;

function Row({ r }) {
  const { t } = useT();
  const info = dueInfo(r.due_date);
  const bad = r.days < 0;
  return (
    <li className={`rem-row ${bad ? 'rem-bad' : 'rem-soon'}`}>
      <Link to={`/loans/${r.loan_id}`} className="rem-main">
        <span className={`rem-ic tone-${bad ? 'bad' : 'warn'}`}>{bad ? <AlertTriangle size={18} aria-hidden="true" /> : <CalendarClock size={18} aria-hidden="true" />}</span>
        <span className="rem-text">
          <strong>{r.lender}</strong>
          <small>{t('rem.installment', { n: r.seq })} · {fmtDate(r.due_date)} · {info.text}</small>
          {r.late_fee > 0 && <small className="rem-fee">{t('rem.lateFee', { amt: rupee(r.late_fee) })}</small>}
        </span>
        <span className="rem-amt tnum">{rupee(r.amount)}</span>
        <ChevronRight size={16} className="rem-go" aria-hidden="true" />
      </Link>
      {r.lender_phone && (
        <a className="rem-call" href={`tel:${String(r.lender_phone).replace(/[^\d+]/g, '')}`} aria-label={t('rem.callLender', { name: r.lender })}>
          <Phone size={16} aria-hidden="true" /><span>{t('common.call')}</span>
        </a>
      )}
    </li>
  );
}

/** Overdue + due-soon list for the dashboard. Renders nothing when there is nothing to remind about. */
export default function RemindersCard({ data }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  if (!data || data.count === 0) return null;
  const items = [...data.overdue, ...data.due_soon];
  const shown = all ? items : items.slice(0, TOP);
  return (
    <Card className="rem-card" id="reminders">
      <CardHead
        title={t('rem.title')}
        sub={data.overdue.length ? t('rem.totalOverdue', { amt: rupee(data.overdue_amount) }) : t('rem.sub')}
        action={<Badge tone={data.overdue.length ? 'bad' : 'warn'} icon={BellRing}>{data.count}</Badge>}
      />
      <ul className="rem-list">{shown.map((r) => <Row key={r.installment_id} r={r} />)}</ul>
      {items.length > TOP && (
        <button type="button" className="link-sm rem-more" onClick={() => setAll((v) => !v)}>
          {all ? t('rem.showLess') : t('rem.showMore', { n: items.length })}
        </button>
      )}
    </Card>
  );
}
