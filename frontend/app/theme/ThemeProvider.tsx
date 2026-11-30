'use client';

import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { applyTheme, persistTheme, readStoredTheme, type ColorScheme } from './colorScheme';

type ThemeContextValue = {
  theme: ColorScheme;
  setTheme: (theme: ColorScheme) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ColorScheme>('light');

  useLayoutEffect(() => {
    const stored = readStoredTheme();
    applyTheme(stored);
    if (stored !== 'light') setThemeState(stored);
  }, []);

  const setTheme = (next: ColorScheme) => {
    persistTheme(next);
    setThemeState(next);
  };

  const value = useMemo(() => ({ theme, setTheme }), [theme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ColorScheme {
  return useContext(ThemeContext).theme;
}

export function useSetTheme(): (theme: ColorScheme) => void {
  return useContext(ThemeContext).setTheme;
}
