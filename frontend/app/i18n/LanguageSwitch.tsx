'use client';

import cn from 'classnames';
import { useLang, useSetLang } from './LanguageProvider';
import styles from './languageSwitch.module.css';

export function LanguageSwitch({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const lang = useLang();
  const setLang = useSetLang();

  return (
    <div
      className={cn(styles.switch, compact && styles.compact, className)}
      role="group"
      aria-label={lang === 'ru' ? 'Язык' : 'Тил'}
    >
      <button
        type="button"
        className={lang === 'uz' ? styles.active : undefined}
        onClick={() => setLang('uz')}
        aria-pressed={lang === 'uz'}
      >
        {compact ? 'ЎЗ' : 'Ўзбекча'}
      </button>
      <button
        type="button"
        className={lang === 'ru' ? styles.active : undefined}
        onClick={() => setLang('ru')}
        aria-pressed={lang === 'ru'}
      >
        {compact ? 'РУ' : 'Русский'}
      </button>
    </div>
  );
}
