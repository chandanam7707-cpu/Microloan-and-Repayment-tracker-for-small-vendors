import { Home, Landmark, Wallet, Gauge, CalendarRange, HeartPulse } from 'lucide-react';

/** `labelKey` is an i18n key; resolve it with t() where rendered. */
export const NAV = [
  { to: '/', labelKey: 'nav.home', icon: Home, end: true },
  { to: '/loans', labelKey: 'nav.loans', icon: Landmark },
  { to: '/cash', labelKey: 'nav.cash', icon: Wallet },
  { to: '/planner', labelKey: 'nav.planner', icon: Gauge },
  { to: '/seasonal', labelKey: 'nav.seasonal', icon: CalendarRange, tone: 'blue' },
  { to: '/health', labelKey: 'nav.health', icon: HeartPulse, tone: 'blue' },
];

/** The two blue modules, also surfaced as tiles on Home so they are reachable from the mobile tab bar. */
export const MODULES = NAV.filter((n) => n.tone === 'blue');
