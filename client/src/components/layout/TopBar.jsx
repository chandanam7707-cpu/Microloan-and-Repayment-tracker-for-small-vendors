import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import Brand from './Brand.jsx';
import Avatar from '../ui/Avatar.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useReminders } from '../../hooks/useReminders.js';
import { useT } from '../../i18n/LangContext.jsx';

export default function TopBar() {
  const { user } = useAuth();
  const { t, tn } = useT();
  const { count, overdueCount } = useReminders();
  return (
    <header className="topbar">
      <Link to="/" className="topbar-brand" aria-label={t('nav.home')}><Brand /></Link>
      <div className="topbar-right">
        <Link to="/#reminders" className={`topbar-bell${overdueCount ? ' is-alert' : ''}`} aria-label={count ? tn('rem.bellAria', count) : t('nav.reminders')}>
          <Bell size={20} aria-hidden="true" />
          {count > 0 && <span className="bell-count">{count > 9 ? '9+' : count}</span>}
        </Link>
        <Link to="/profile" className="topbar-avatar" aria-label={t('nav.profile')}><Avatar name={user?.name} size={38} /></Link>
      </div>
    </header>
  );
}
