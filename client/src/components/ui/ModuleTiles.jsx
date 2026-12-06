import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { MODULES } from '../layout/nav.js';
import { useT } from '../../i18n/LangContext.jsx';

const SUB = { '/seasonal': 'sz.tileSub', '/health': 'hl.tileSub' };

export default function ModuleTiles() {
  const { t } = useT();
  return (
    <div className="mod-tiles mod-blue">
      {MODULES.map((m) => (
        <Link key={m.to} to={m.to} className="mod-tile">
          <span className="mod-tile-ic"><m.icon size={22} aria-hidden="true" /></span>
          <span className="mod-tile-text"><strong>{t(m.labelKey)}</strong><small>{t(SUB[m.to])}</small></span>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}
