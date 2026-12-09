'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import { formatDisplayDate, formatDisplayTime } from '@/app/utils/formatDisplayDate';
import { getDescriptionDocument } from '@/app/service/documents/getDescriptionDocument';
import {
  ChangeLogEntry,
  fetchDeletedChangeLogs,
} from '@/app/service/changeLogs/getChangeLogs';
import { ChangeLogModal } from './ChangeLogModal';
import styles from './ChangeLogModal.module.css';

interface DeletedHistoryModalProps {
  open: boolean;
  entityType: 'DOCUMENT' | 'REFERENCE';
  typeFilter?: string;
  token: string | undefined;
  references?: any[];
  onClose: () => void;
}

function oldValue(row: ChangeLogEntry, path: string): unknown {
  return row.changes?.find((item) => item.path === path)?.oldValue;
}

function rowTitle(row: ChangeLogEntry): string {
  if (row.entityType === 'DOCUMENT') {
    const type = String(oldValue(row, 'documentType') || '');
    const description = type ? getDescriptionDocument(type) : '';
    const label = description ? t(description) : type || row.title;
    return `${label} №${row.entityId}`;
  }
  const name = oldValue(row, 'name');
  return name ? String(name) : row.title || `№${row.entityId}`;
}

export function DeletedHistoryModal({
  open,
  entityType,
  typeFilter,
  token,
  references,
  onClose,
}: DeletedHistoryModalProps): JSX.Element | null {
  useLang();
  const [rows, setRows] = useState<ChangeLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<ChangeLogEntry | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !selected) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, selected]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setRows([]);
    setSelected(null);
    fetchDeletedChangeLogs(entityType, token, typeFilter)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, entityType, token, typeFilter]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <>
      <div className={styles.overlay} onClick={onClose}>
        <div
          className={styles.dialog}
          onClick={(event) => event.stopPropagation()}
          role="dialog"
          aria-modal="true"
        >
          <div className={styles.header}>
            <h3 className={styles.title}>{t('Тўлиқ ўчирилганлар')}</h3>
            <button type="button" className={styles.close} onClick={onClose} aria-label={t('Ёпиш')}>
              ×
            </button>
          </div>
          <div className={styles.body}>
            {loading && <div className={styles.loading}>{t('Юкланмоқда...')}</div>}
            {failed && <div className={styles.error}>{t('Тарихни юклаб бўлмади')}</div>}
            {!loading && !failed && rows.length === 0 && (
              <div className={styles.empty}>{t('Тўлиқ ўчирилганлар йўқ')}</div>
            )}
            {rows.map((row) => {
              const when = Number(row.changedAt);
              return (
                <button
                  key={row.id}
                  type="button"
                  className={styles.deletedRow}
                  onClick={() => setSelected(row)}
                >
                  <span>
                    {formatDisplayDate(when)} {formatDisplayTime(when)}
                  </span>
                  <span>{row.userName || '—'}</span>
                  <span>{rowTitle(row)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <ChangeLogModal
        open={selected != null}
        title={selected ? rowTitle(selected) : ''}
        entityType={entityType}
        entityId={selected?.entityId}
        token={token}
        references={references}
        onClose={() => setSelected(null)}
      />
    </>,
    document.body,
  );
}
