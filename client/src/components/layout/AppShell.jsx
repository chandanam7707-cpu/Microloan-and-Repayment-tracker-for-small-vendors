import { Suspense, useEffect } from 'react';
import { Navigate, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import TopBar from './TopBar.jsx';
import BottomNav from './BottomNav.jsx';
import Sidebar from './Sidebar.jsx';
import { SheetsProvider } from '../../context/SheetsContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useT } from '../../i18n/LangContext.jsx';
import { PageSkeleton, Skeleton } from '../ui/Skeleton.jsx';

function Fallback() {
  return (
    <PageSkeleton>
      <Skeleton w="45%" h={30} /><Skeleton h={160} r={20} className="mt" /><Skeleton h={90} r={20} className="mt" />
    </PageSkeleton>
  );
}

export default function AppShell() {
  const { authed } = useAuth();
  const { t } = useT();
  const location = useLocation();
  const outlet = useOutlet();

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);
  if (!authed) return <Navigate to="/login" replace />;

  return (
    <SheetsProvider>
      <div className="shell">
        <a href="#main" className="skip-link">{t('nav.skip')}</a>
        <Sidebar />
        <TopBar />
        <main id="main" className="main" tabIndex={-1}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname} className="route"
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            >
              <Suspense fallback={<Fallback />}>{outlet}</Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <BottomNav />
      </div>
    </SheetsProvider>
  );
}
