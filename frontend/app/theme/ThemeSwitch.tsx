'use client';

import cn from 'classnames';
import { useLang } from '@/app/i18n/LanguageProvider';
import { useSetTheme, useTheme } from './ThemeProvider';
import styles from './themeSwitch.module.css';

export function ThemeSwitch({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const theme = useTheme();
  const setTheme = useSetTheme();
  const lang = useLang();
  const lightLabel = compact ? (lang === 'ru' ? 'СВ' : 'ЁР') : (lang === 'ru' ? 'Светлая' : 'Ёруғ');
  const darkLabel = compact ? (lang === 'ru' ? 'ТЁ' : 'ҚОР') : (lang === 'ru' ? 'Тёмная' : 'Қоронғи');

  return (
    <div
      className={cn(styles.switch, compact && styles.compact, className)}
      role="group"
      aria-label={lang === 'ru' ? 'Тема' : 'Мавзу'}
    >
      <button
        type="button"
        className={theme === 'light' ? styles.active : undefined}
        onClick={() => setTheme('light')}
        aria-pressed={theme === 'light'}
      >
        {lightLabel}
      </button>
      <button
        type="button"
        className={theme === 'dark' ? styles.active : undefined}
        onClick={() => setTheme('dark')}
        aria-pressed={theme === 'dark'}
      >
        {darkLabel}
      </button>
    </div>
  );
}
