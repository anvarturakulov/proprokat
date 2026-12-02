'use client';

import cn from 'classnames';
import { useLang, useSetLang } from './LanguageProvider';
import styles from './languageSwitch.module.css';

export function LanguageSwitch({
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const lang = useLang();
  const setLang = useSetLang();
  const russian = lang === 'ru';

  return (
    <div
      className={cn(styles.switch, russian && styles.on, className)}
      role="group"
      aria-label={russian ? 'Язык' : 'Тил'}
    >
      <span className={styles.thumb} aria-hidden />
      <button
        type="button"
        className={!russian ? styles.active : undefined}
        onClick={() => setLang('uz')}
        aria-pressed={!russian}
        title="Ўзбекча"
      >
        ЎЗ
      </button>
      <button
        type="button"
        className={russian ? styles.active : undefined}
        onClick={() => setLang('ru')}
        aria-pressed={russian}
        title="Русский"
      >
        РУ
      </button>
    </div>
  );
}
