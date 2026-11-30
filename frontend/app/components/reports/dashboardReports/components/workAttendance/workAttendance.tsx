'use client';
import { t } from '@/app/i18n/t';

import { Fragment, useMemo, useState } from 'react';
import { WorkAttendanceProps } from './workAttendance.props';
import styles from './workAttendance.module.css';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { useAppContext } from '@/app/context/app.context';
import { getDocument } from '@/app/components/journals/journal/helpers/journal.functions';
import { formatDisplayDateOrDash } from '@/app/utils/formatDisplayDate';
import { formatGroupedAmount, minutesToTime } from '@/app/service/documents/workHours';

type AttendanceLine = {
  documentId: number;
  date: number;
  arrivalMinutes: number | null;
  departureMinutes: number | null;
  hours: number;
};

type WorkerRow = {
  workerId: number;
  name: string;
  hours: number;
  days: number;
  lines: AttendanceLine[];
};

type ReportValues = {
  workers: WorkerRow[];
  totalHours: number;
};

const emptyValues = (): ReportValues => ({ workers: [], totalHours: 0 });

const normalizeLine = (raw: any): AttendanceLine => ({
  documentId: Number(raw?.documentId) || 0,
  date: Number(raw?.date) || 0,
  arrivalMinutes:
    raw?.arrivalMinutes == null ? null : Number(raw.arrivalMinutes),
  departureMinutes:
    raw?.departureMinutes == null ? null : Number(raw.departureMinutes),
  hours: Number(raw?.hours) || 0,
});

const normalizeWorker = (raw: any): WorkerRow => ({
  workerId: Number(raw?.workerId) || 0,
  name: String(raw?.name ?? ''),
  hours: Number(raw?.hours) || 0,
  days: Number(raw?.days) || 0,
  lines: Array.isArray(raw?.lines) ? raw.lines.map(normalizeLine) : [],
});

export const WorkAttendance = ({
  className,
  data,
  ...props
}: WorkAttendanceProps): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const token = mainData.users.user?.token;
  const contentName = mainData.document.contentName;
  const enterpriseName = useEnterpriseName();
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const values: ReportValues = useMemo(() => {
    const block = Array.isArray(data)
      ? data.find(
          (item: { reportType?: string }) =>
            item?.reportType === 'WorkAttendance',
        )
      : null;
    const raw = block?.values;
    if (!raw || typeof raw !== 'object') return emptyValues();
    return {
      workers: Array.isArray(raw.workers)
        ? raw.workers.map(normalizeWorker)
        : [],
      totalHours: Number(raw.totalHours) || 0,
    };
  }, [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return values.workers.filter(
      (row) => !q || row.name.toLowerCase().includes(q),
    );
  }, [values.workers, query]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => {
          acc.hours += row.hours;
          acc.days += row.days;
          return acc;
        },
        { hours: 0, days: 0 },
      ),
    [rows],
  );

  const hasLoaded = Array.isArray(data)
    ? data.some(
        (item: { reportType?: string }) =>
          item?.reportType === 'WorkAttendance',
      )
    : false;

  const toggleWorker = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openDocument = (docId: number) => {
    if (!docId) return;
    getDocument(docId, setMainData, token, mainData, contentName);
  };

  return (
    <div className={`${styles.container} ${className || ''}`} {...props}>
      <div className={styles.title}>
        {t("Кунлик давомат")}
        {enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {t("Ўтказилган ҳужжатлар. Соатга босинг — кунлар бўйича")}
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ходим бўйича қидириш")}
        />
      </div>

      {!hasLoaded ? null : rows.length === 0 ? (
        <div className={styles.empty}>
          {values.workers.length === 0
            ? t("Давомат ҳужжатлари йўқ")
            : t("Топилмади")}
        </div>
      ) : (
        <div className={styles.tableWrap} data-report-scroll>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.nameCol}>{t("Ходим")}</th>
                <th className={styles.numCol}>{t("Кунлар")}</th>
                <th className={styles.numCol}>{t("Жами соат")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((worker) => {
                const expanded = expandedIds.has(worker.workerId);
                return (
                  <Fragment key={worker.workerId}>
                    <tr>
                      <td className={styles.nameCol}>
                        {worker.name || `#${worker.workerId}`}
                      </td>
                      <td className={styles.numCol}>{worker.days}</td>
                      <td className={styles.numCol}>
                        <button
                          type="button"
                          className={styles.hoursBtn}
                          onClick={() => toggleWorker(worker.workerId)}
                        >
                          {formatGroupedAmount(worker.hours)}
                        </button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td className={styles.detailsCell} colSpan={3}>
                          <table className={styles.innerTable}>
                            <thead>
                              <tr>
                                <th>{t("Сана")}</th>
                                <th>{t("Келди")}</th>
                                <th>{t("Кетди")}</th>
                                <th>{t("Соат")}</th>
                                <th>{t("Ҳужжат")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {worker.lines.map((line) => (
                                <tr key={`${line.documentId}-${line.date}`}>
                                  <td className={styles.numCol}>
                                    {formatDisplayDateOrDash(line.date)}
                                  </td>
                                  <td className={styles.numCol}>
                                    {minutesToTime(line.arrivalMinutes) || '—'}
                                  </td>
                                  <td className={styles.numCol}>
                                    {minutesToTime(line.departureMinutes) || '—'}
                                  </td>
                                  <td className={styles.numCol}>
                                    {formatGroupedAmount(line.hours)}
                                  </td>
                                  <td className={styles.numCol}>
                                    <button
                                      type="button"
                                      className={styles.docLink}
                                      onClick={() =>
                                        openDocument(line.documentId)
                                      }
                                    >
                                      № {line.documentId}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr className={styles.footer}>
                <td>{t("Жами")}</td>
                <td className={styles.numCol}>{totals.days}</td>
                <td className={styles.numCol}>
                  {formatGroupedAmount(totals.hours)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
