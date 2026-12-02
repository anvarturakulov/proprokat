'use client';

import cn from 'classnames';
import { MoonIcon, SunIcon } from '@heroicons/react/24/outline';
import { useLang } from '@/app/i18n/LanguageProvider';
import { useSetTheme, useTheme } from './ThemeProvider';
import styles from './themeSwitch.module.css';

export function ThemeSwitch({
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const theme = useTheme();
  const setTheme = useSetTheme();
  const lang = useLang();
  const dark = theme === 'dark';
  const lightTitle = lang === 'ru' ? 'Светлая' : 'Ёруғ';
  const darkTitle = lang === 'ru' ? 'Тёмная' : 'Қоронғи';

  return (
    <div
      className={cn(styles.switch, dark && styles.on, className)}
      role="group"
      aria-label={lang === 'ru' ? 'Тема' : 'Мавзу'}
    >
      <span className={styles.thumb} aria-hidden />
      <button
        type="button"
        className={!dark ? styles.active : undefined}
        onClick={() => setTheme('light')}
        aria-pressed={!dark}
        title={lightTitle}
      >
        <SunIcon />
      </button>
      <button
        type="button"
        className={dark ? styles.active : undefined}
        onClick={() => setTheme('dark')}
        aria-pressed={dark}
        title={darkTitle}
      >
        <MoonIcon />
      </button>
    </div>
  );
}
