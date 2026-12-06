import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupported, setLangState, tr, trn } from './translate.js';

const KEY = 'vlt_lang';
const LangContext = createContext({ lang: 'en', setLang: () => {}, t: tr, tn: trn });

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && isSupported(saved)) return saved;
  } catch { /* storage unavailable */ }
  const guess = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').slice(0, 2).toLowerCase();
  return isSupported(guess) ? guess : 'en';
}

export function LangProvider({ children }) {
  const [lang, setLangRaw] = useState(initialLang);
  setLangState(lang); // keep the module-level translator in step before children render

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(KEY, lang); } catch { /* storage unavailable */ }
  }, [lang]);

  const setLang = useCallback((l) => { if (isSupported(l)) setLangRaw(l); }, []);
  const value = useMemo(() => ({ lang, setLang, t: tr, tn: trn }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** const { t, tn, lang, setLang } = useT() */
export const useT = () => useContext(LangContext);
