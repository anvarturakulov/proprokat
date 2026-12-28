'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import { formatDisplayDate, formatDisplayTime } from '@/app/utils/formatDisplayDate';
import { getDescriptionDocument } from '@/app/service/documents/getDescriptionDocument';
import { REFERENCE_TYPE_LABELS } from '@/app/utils/referencePermissions';
import { TypeReference } from '@/app/interfaces/reference.interface';
import {
  ChangeLogAction,
  ChangeLogEntry,
  fetchChangeLogs,
} from '@/app/service/changeLogs/getChangeLogs';
import styles from './ChangeLogModal.module.css';

const ACTION_LABEL: Record<ChangeLogAction, string> = {
  CREATE: 'Яратилди',
  UPDATE: 'Ўзгартирилди',
  DELETE: 'Ўчирилди',
  POST: 'Ўтказилди',
  UNPOST: 'Ўтказма бекор қилинди',
};

const FIELD_LABEL: Record<string, string> = {
  date: 'Сана',
  documentType: 'Хужжат тури',
  docStatus: 'Холат',
  enterpriseId: 'Корхона',
  isInterEnterprise: 'Корхоналараро',
  sourceEnterpriseId: 'Юборувчи корхона',
  targetEnterpriseId: 'Олувчи корхона',
  documentTypeForSender: 'Юборувчи учун тури',
  documentTypeForReceiver: 'Олувчи учун тури',
  isLocked: 'Қулфланган',
  rejectionReason: 'Рад этиш сабаби',
  name: 'Номи',
  article: 'Артикул',
  typeReference: 'Справочник тури',
  parentId: 'Папка',
  isFolder: 'Папка',
  senderId: 'Берувчи',
  receiverId: 'Олувчи',
  analiticId: 'Аналитика',
  productForChargeId: 'Харажат учун махсулот',
  count: 'Миқдор',
  price: 'Нарх',
  total: 'Сумма',
  costPrice: 'Таннарх',
  costTotal: 'Таннарх суммаси',
  comment: 'Изох',
  driver: 'Хайдовчи исми',
  driverPhone: 'Хайдовчи телефони',
  currency: 'Валюта',
  usd: 'USD',
  firstPrice: '1-нарх',
  secondPrice: '2-нарх',
  thirdPrice: '3-нарх',
  phone: 'Телефон',
  phone2: 'Телефон 2',
  phoneGlobal: 'Телефон',
  address: 'Манзил',
  unit: 'Ўлчов',
  markToDeleted: 'Ўчиришга белги',
  balance: 'Қолдиқ',
  plannedCount: 'Режа',
  hourlyTariff: 'Соатлик тариф',
  dailyTariff: 'Кунлик тариф',
  rentSum: 'Ижара суммаси',
  dailyRent: 'Кунлик ижара',
  tableType: 'Жадвал тури',
  contractNumber: 'Шартнома рақами',
  deadlineDate: 'Муддат',
  settlementDate: 'Ҳисоб санаси',
  returnDateTime: 'Қайтиш вақти',
  cashReceived: 'Нақд',
  plasticReceived: 'Пластик',
  bankPayment: 'Банк',
  discount: 'Чегирма',
  debtSum: 'Қарз',
  debtComment: 'Қарз изохи',
  formworkLayout: 'Опалубка',
  tmzWorks: 'Ишлар',
  tmzMaterials: 'Материаллар',
  tmzTechMap: 'Техкарт',
  tmzComponents: 'Таркиб',
  tmzPricing: 'Нархлаш',
  filesFromScaling: 'Файллар',
  filesFromDrawing: 'Чизмалар',
  _added: 'Қатор қўшилди',
  _removed: 'Қатор ўчирилди',
};

const REFERENCE_FIELDS = new Set([
  'senderId',
  'receiverId',
  'analiticId',
  'productForChargeId',
  'carId',
  'senderPersonId',
  'materialResponsiblePersonId',
  'mediatorId',
  'partnerId',
  'delivererId',
  'parentId',
  'workDeptId',
  'shortNameId',
  'sizeId',
  'colorId',
  'textureId',
  'manufactureId',
  'unitId',
  'plasticStorageId',
  'bankStorageId',
  'lineStorageId',
  'referredByMediatorId',
  'clientForSectionId',
]);

const DATE_FIELDS = new Set([
  'date',
  'deadlineDate',
  'settlementDate',
  'returnDateTime',
  'changedAt',
]);

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Очиқ',
  PENDING: 'Кутилмоқда',
  PROVEDEN: 'Ўтказилган',
  REJECTED: 'Рад этилган',
  DELETED: 'Ўчирилган',
};

const DOCUMENT_TYPE_FIELDS = new Set([
  'documentType',
  'documentTypeForSender',
  'documentTypeForReceiver',
]);

interface ChangeLogModalProps {
  open: boolean;
  title: string;
  entityType: 'DOCUMENT' | 'REFERENCE';
  entityId: number | string | undefined;
  token: string | undefined;
  references?: any[];
  onClose: () => void;
}

function fieldKey(path: string): string {
  const parts = path.split('.');
  return parts[parts.length - 1] || path;
}

function fieldLabel(path: string): string {
  const line = path.match(/^lines\.([^.]+)\.(.+)$/);
  if (line) {
    const key = line[2];
    const label = t(FIELD_LABEL[key] || key);
    if (key === '_added' || key === '_removed') {
      return `${label} (${line[1]})`;
    }
    return `${t('Қатор')} ${line[1]} / ${label}`;
  }
  const key = fieldKey(path);
  return t(FIELD_LABEL[key] || key);
}

function lookupReferenceName(references: any[] | undefined, id: unknown): string | null {
  if (!references || id == null || id === '') return null;
  const found = references.find((item) => String(item?.id) === String(id));
  return found?.name || null;
}

function formatScalar(
  field: string,
  value: unknown,
  references?: any[],
): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? t('ҳа') : t('йўқ');
  if (typeof value === 'object') return JSON.stringify(value);
  if (DOCUMENT_TYPE_FIELDS.has(field)) {
    const description = getDescriptionDocument(String(value));
    return description ? t(description) : String(value);
  }
  if (field === 'docStatus') {
    return t(STATUS_LABEL[String(value)] || String(value));
  }
  if (field === 'typeReference') {
    const label = REFERENCE_TYPE_LABELS[String(value) as TypeReference];
    return label ? t(label) : String(value);
  }
  if (REFERENCE_FIELDS.has(field)) {
    const name = lookupReferenceName(references, value);
    if (name) return `${name} (${value})`;
  }
  if (DATE_FIELDS.has(field)) {
    const ms = Number(value);
    if (Number.isFinite(ms) && ms > 1e11) {
      return `${formatDisplayDate(ms)} ${formatDisplayTime(ms)}`.trim();
    }
  }
  return String(value);
}

function ValueView({
  field,
  value,
  references,
}: {
  field: string;
  value: unknown;
  references?: any[];
}) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, item]) => item != null && item !== '' && item !== false && item !== 0,
    );
    if (!entries.length) return <span>—</span>;
    return (
      <ul className={styles.sub}>
        {entries.map(([key, item]) => (
          <li key={key}>
            {t(FIELD_LABEL[key] || key)}: {formatScalar(key, item, references)}
          </li>
        ))}
      </ul>
    );
  }
  return <span>{formatScalar(field, value, references)}</span>;
}

export function ChangeLogModal({
  open,
  title,
  entityType,
  entityId,
  token,
  references,
  onClose,
}: ChangeLogModalProps): JSX.Element | null {
  useLang();
  const [rows, setRows] = useState<ChangeLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || entityId == null) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setRows([]);
    fetchChangeLogs(entityType, entityId, token)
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
  }, [open, entityType, entityId, token]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.dialog}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className={styles.header}>
          <h3 className={styles.title}>{t('Тарих')}: {title}</h3>
          <button type="button" className={styles.close} onClick={onClose} aria-label={t('Ёпиш')}>
            ×
          </button>
        </div>
        <div className={styles.body}>
          {loading && <div className={styles.loading}>{t('Юкланмоқда...')}</div>}
          {failed && <div className={styles.error}>{t('Тарихни юклаб бўлмади')}</div>}
          {!loading && !failed && rows.length === 0 && (
            <div className={styles.empty}>{t('Ўзгаришлар ҳали ёзилмаган')}</div>
          )}
          {rows.map((row) => {
            const when = Number(row.changedAt);
            return (
              <article key={row.id} className={styles.entry}>
                <div className={styles.meta}>
                  <span>
                    {formatDisplayDate(when)} {formatDisplayTime(when)}
                  </span>
                  <span>{row.userName || '—'}</span>
                  <span className={styles.action}>{t(ACTION_LABEL[row.action] || row.action)}</span>
                </div>
                {row.changes?.length > 0 && (
                  <ul className={styles.changes}>
                    {row.changes.map((change, index) => (
                      <li key={`${change.path}-${index}`} className={styles.change}>
                        <span className={styles.path}>{fieldLabel(change.path)}</span>
                        <span className={styles.values}>
                          <ValueView
                            field={fieldKey(change.path)}
                            value={change.oldValue}
                            references={references}
                          />
                          <span className={styles.arrow}>→</span>
                          <ValueView
                            field={fieldKey(change.path)}
                            value={change.newValue}
                            references={references}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
