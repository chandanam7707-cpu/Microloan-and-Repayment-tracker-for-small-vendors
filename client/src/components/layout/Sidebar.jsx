import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, Plus } from 'lucide-react';
import { NAV } from './nav.js';
import Brand from './Brand.jsx';
import Avatar from '../ui/Avatar.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSheets } from '../../context/SheetsContext.jsx';
import { useReminders } from '../../hooks/useReminders.js';
import { useT } from '../../i18n/LangContext.jsx';

export default function Sidebar() {
  const { user } = useAuth();
  const { openMenu } = useSheets();
  const { pathname } = useLocation();
  const { t } = useT();
  const { count } = useReminders();
  return (
    <aside className="sidebar">
      <div className="sidebar-top"><Brand /></div>
      <button type="button" className="sidebar-add" onClick={openMenu}><Plus size={18} strokeWidth={2.6} aria-hidden="true" />{t('nav.quickAdd')}</button>
      <nav className="side-nav" aria-label={t('nav.main')}>
        {NAV.map((item) => {
          const on = item.end ? pathname === item.to : pathname.startsWith(item.to);
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className={`side-link${on ? ' on' : ''}${item.tone === 'blue' ? ' is-blue' : ''}`}>
              {on && <motion.span layoutId="side-pill" className="side-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <item.icon size={20} aria-hidden="true" /><span>{t(item.labelKey)}</span>{item.to === '/' && count > 0 && <em className="nav-badge">{count > 9 ? '9+' : count}</em>}
            </NavLink>
          );
        })}
      </nav>
      <NavLink to="/profile" className={({ isActive }) => `side-user${isActive ? ' on' : ''}`} aria-label={t('nav.profile')}>
        <Avatar name={user?.name} size={40} />
        <span className="side-user-text"><strong>{user?.name || t('nav.account')}</strong><small>{user?.email || t('nav.profileSub')}</small></span>
        <ChevronRight size={16} aria-hidden="true" />
      </NavLink>
    </aside>
  );
}
