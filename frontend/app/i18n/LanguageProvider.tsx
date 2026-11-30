'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  persistLang,
  readStoredLang,
  setCurrentLang,
  type Lang,
} from './language';

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'uz',
  setLang: () => {},
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('uz');
  setCurrentLang(lang);

  useEffect(() => {
    const stored = readStoredLang();
    setCurrentLang(stored);
    persistLang(stored);
    if (stored !== lang) setLangState(stored);
    // Load the saved language once, after the first paint matches the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLang = (next: Lang) => {
    setCurrentLang(next);
    persistLang(next);
    setLangState(next);
  };

  const value = useMemo(() => ({ lang, setLang }), [lang]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLang(): Lang {
  return useContext(LanguageContext).lang;
}

export function useSetLang(): (lang: Lang) => void {
  return useContext(LanguageContext).setLang;
}
