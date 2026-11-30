'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import {
  persistLang,
  readBootLang,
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

  useLayoutEffect(() => {
    const stored = readBootLang();
    setCurrentLang(stored);
    document.documentElement.lang = stored;
    if (stored !== 'uz') setLangState(stored);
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
