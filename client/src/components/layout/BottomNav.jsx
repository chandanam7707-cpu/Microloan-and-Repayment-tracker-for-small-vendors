import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { NAV } from './nav.js';
import { useSheets } from '../../context/SheetsContext.jsx';
import { useT } from '../../i18n/LangContext.jsx';

function Tab({ item }) {
  const { pathname } = useLocation();
  const { t } = useT();
  const on = item.end ? pathname === item.to : pathname.startsWith(item.to);
  return (
    <NavLink to={item.to} end={item.end} className={`tab${on ? ' on' : ''}`} aria-label={t(item.labelKey)}>
      {on && <motion.span layoutId="tab-pill" className="tab-pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
      <item.icon size={22} strokeWidth={on ? 2.4 : 2} aria-hidden="true" className="tab-ic" />
      <span className="tab-label">{t(item.labelKey)}</span>
    </NavLink>
  );
}

export default function BottomNav() {
  const { openMenu } = useSheets();
  const { t } = useT();
  return (
    <nav className="bottom-nav" aria-label={t('nav.main')}>
      <div className="bottom-nav-inner">
        <Tab item={NAV[0]} />
        <Tab item={NAV[1]} />
        <div className="tab-fab-slot">
          <motion.button type="button" className="tab-fab" aria-label={t('nav.quickAdd')} onClick={openMenu} whileTap={{ scale: 0.9 }} whileHover={{ scale: 1.04 }}>
            <Plus size={28} strokeWidth={2.6} aria-hidden="true" />
          </motion.button>
        </div>
        <Tab item={NAV[2]} />
        <Tab item={NAV[3]} />
      </div>
    </nav>
  );
}
