import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'vlt_theme';
const ThemeContext = createContext({ theme: 'system', resolved: 'light', setTheme: () => {} });

const read = () => { try { const t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'system'; } catch { return 'system'; } };
const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme); else root.removeAttribute('data-theme');
  const dark = theme === 'dark' || (theme === 'system' && systemDark());
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const m = document.createElement('meta');
  m.name = 'theme-color'; m.content = dark ? '#07100d' : '#f2f6f4';
  document.head.appendChild(m);
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(read);
  const [sysDark, setSysDark] = useState(systemDark);

  useEffect(() => { applyTheme(theme); }, [theme, sysDark]);
  useEffect(() => {
    const m = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setSysDark(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);

  const setTheme = useCallback((t) => {
    setThemeState(t);
    try { t === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, t); } catch { /* ignore */ }
  }, []);
  const resolved = theme === 'system' ? (sysDark ? 'dark' : 'light') : theme;
  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
