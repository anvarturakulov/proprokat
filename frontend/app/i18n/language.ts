export type Lang = 'uz' | 'ru';

export const LANG_STORAGE_KEY = 'kord.lang';

declare global {
  interface Window {
    __KORD_LANG?: Lang;
  }
}

let currentLang: Lang = 'uz';

export function getLang(): Lang {
  return currentLang;
}

export function setCurrentLang(lang: Lang): void {
  currentLang = lang;
}

export function readStoredLang(): Lang {
  if (typeof window === 'undefined') return 'uz';
  try {
    const value = window.localStorage.getItem(LANG_STORAGE_KEY);
    return value === 'ru' ? 'ru' : 'uz';
  } catch {
    return 'uz';
  }
}

/** Language captured by the boot script before React hydrates. */
export function readBootLang(): Lang {
  if (typeof window === 'undefined') return 'uz';
  const boot = window.__KORD_LANG;
  if (boot === 'ru' || boot === 'uz') return boot;
  return readStoredLang();
}

export function persistLang(lang: Lang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore quota / private mode */
  }
  document.documentElement.lang = lang;
}
