'use client';
import { t } from '@/app/i18n/t';

import { Fragment, useMemo, useState } from 'react';
import { ConcreteWorkProps } from './concreteWork.props';
import styles from './concreteWork.module.css';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { useAppContext } from '@/app/context/app.context';
import { getDocument } from '@/app/components/journals/journal/helpers/journal.functions';
import { formatDisplayDateOrDash } from '@/app/utils/formatDisplayDate';
import { formatGroupedAmount } from '@/app/service/documents/workHours';

type WorkLine = {
  documentId: number;
  date: number;
  departmentName: string;
  workerId: number;
  workerName: string;
  serviceId: number;
  serviceName: string;
  cashName: string;
  revenue: number;
  percent: number;
  salary: number;
  companyShare: number;
  comment: string;
};

type WorkGroup = {
  id: number;
  name: string;
  jobs: number;
  revenue: number;
  salary: number;
  companyShare: number;
  lines: WorkLine[];
};

const normalizeLine = (raw: any): WorkLine => ({
  documentId: Number(raw?.documentId) || 0,
  date: Number(raw?.date) || 0,
  departmentName: String(raw?.departmentName ?? ''),
  workerId: Number(raw?.workerId) || 0,
  workerName: String(raw?.workerName ?? ''),
  serviceId: Number(raw?.serviceId) || 0,
  serviceName: String(raw?.serviceName ?? ''),
  cashName: String(raw?.cashName ?? ''),
  revenue: Number(raw?.revenue) || 0,
  percent: Number(raw?.percent) || 0,
  salary: Number(raw?.salary) || 0,
  companyShare: Number(raw?.companyShare) || 0,
  comment: String(raw?.comment ?? ''),
});

const groupLines = (
  lines: WorkLine[],
  idOf: (line: WorkLine) => number,
  nameOf: (line: WorkLine) => string,
): WorkGroup[] => {
  const map = new Map<number, WorkGroup>();
  for (const line of lines) {
    const id = idOf(line);
    let group = map.get(id);
    if (!group) {
      group = {
        id,
        name: nameOf(line),
        jobs: 0,
        revenue: 0,
        salary: 0,
        companyShare: 0,
        lines: [],
      };
      map.set(id, group);
    }
    group.jobs += 1;
    group.revenue += line.revenue;
    group.salary += line.salary;
    group.companyShare += line.companyShare;
    group.lines.push(line);
  }
  return Array.from(map.values()).sort((a, b) =>
    a.name.localeCompare(b.name, 'ru'),
  );
};

export const ConcreteWork = ({
  className,
  data,
  ...props
}: ConcreteWorkProps): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const token = mainData.users.user?.token;
  const contentName = mainData.document.contentName;
  const enterpriseName = useEnterpriseName();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'worker' | 'service'>('worker');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const lines = useMemo(() => {
    const block = Array.isArray(data)
      ? data.find(
          (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
        )
      : null;
    const raw = block?.values?.lines;
    return Array.isArray(raw) ? raw.map(normalizeLine) : [];
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter((line) =>
      `${line.workerName} ${line.serviceName} ${line.departmentName} ${line.comment}`
        .toLowerCase()
        .includes(q),
    );
  }, [lines, query]);

  const groups = useMemo(
    () =>
      mode === 'worker'
        ? groupLines(
            filtered,
            (line) => line.workerId,
            (line) => line.workerName,
          )
        : groupLines(
            filtered,
            (line) => line.serviceId,
            (line) => line.serviceName,
          ),
    [filtered, mode],
  );

  const totals = useMemo(
    () =>
      filtered.reduce(
        (acc, line) => {
          acc.jobs += 1;
          acc.revenue += line.revenue;
          acc.salary += line.salary;
          acc.companyShare += line.companyShare;
          return acc;
        },
        { jobs: 0, revenue: 0, salary: 0, companyShare: 0 },
      ),
    [filtered],
  );

  const hasLoaded = Array.isArray(data)
    ? data.some(
        (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
      )
    : false;

  const toggle = (id: number) => {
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

  const money = (value: number) => formatGroupedAmount(value);

  return (
    <div className={`${styles.container} ${className || ''}`} {...props}>
      <div className={styles.title}>
        {t("Бетон ишлари")}
        {enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {t("Ўтказилган ҳужжатлар. Қаторни очинг — ишлар")}
      </div>

      <div className={styles.toolbar}>
        <button
          type="button"
          className={`${styles.mode} ${mode === 'worker' ? styles.modeActive : ''}`}
          onClick={() => setMode('worker')}
        >
          {t("Ходим")}
        </button>
        <button
          type="button"
          className={`${styles.mode} ${mode === 'service' ? styles.modeActive : ''}`}
          onClick={() => setMode('service')}
        >
          {t("Хизмат")}
        </button>
        <input
          className={styles.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ходим ёки хизмат бўйича қидириш")}
        />
      </div>

      {!hasLoaded ? null : groups.length === 0 ? (
        <div className={styles.empty}>
          {lines.length === 0
            ? t("Бетон ишлари ҳужжатлари йўқ")
            : t("Топилмади")}
        </div>
      ) : (
        <div className={styles.tableWrap} data-report-scroll>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.nameCol}>
                  {mode === 'worker' ? t("Ходим") : t("Хизмат")}
                </th>
                <th className={styles.numCol}>{t("Ишлар сони")}</th>
                <th className={styles.numCol}>{t("Даромад")}</th>
                <th className={styles.numCol}>{t("Ҳисобланган иш ҳақи")}</th>
                <th className={styles.numCol}>{t("Корхона улуши")}</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const expanded = expandedIds.has(group.id);
                return (
                  <Fragment key={`${mode}-${group.id}`}>
                    <tr>
                      <td className={styles.nameCol}>
                        <button
                          type="button"
                          className={styles.hoursBtn}
                          onClick={() => toggle(group.id)}
                        >
                          {group.name || `#${group.id}`}
                        </button>
                      </td>
                      <td className={styles.numCol}>{group.jobs}</td>
                      <td className={styles.numCol}>{money(group.revenue)}</td>
                      <td className={styles.numCol}>{money(group.salary)}</td>
                      <td className={styles.numCol}>{money(group.companyShare)}</td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td className={styles.detailsCell} colSpan={5}>
                          <table className={styles.innerTable}>
                            <thead>
                              <tr>
                                <th>{t("Сана")}</th>
                                <th>{t("Бўлим")}</th>
                                <th>{mode === 'worker' ? t("Хизмат") : t("Ходим")}</th>
                                <th>{t("Касса")}</th>
                                <th>{t("Даромад")}</th>
                                <th>{t("Фоиз")}</th>
                                <th>{t("Ҳисобланган иш ҳақи")}</th>
                                <th>{t("Корхона улуши")}</th>
                                <th>{t("Изоҳ")}</th>
                                <th>{t("Ҳужжат")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {group.lines.map((line) => (
                                <tr key={line.documentId}>
                                  <td className={styles.numCol}>
                                    {formatDisplayDateOrDash(line.date)}
                                  </td>
                                  <td>{line.departmentName || '—'}</td>
                                  <td>
                                    {mode === 'worker'
                                      ? line.serviceName || '—'
                                      : line.workerName || '—'}
                                  </td>
                                  <td>{line.cashName || '—'}</td>
                                  <td className={styles.numCol}>{money(line.revenue)}</td>
                                  <td className={styles.numCol}>{line.percent}</td>
                                  <td className={styles.numCol}>{money(line.salary)}</td>
                                  <td className={styles.numCol}>{money(line.companyShare)}</td>
                                  <td>{line.comment || '—'}</td>
                                  <td className={styles.numCol}>
                                    <button
                                      type="button"
                                      className={styles.docLink}
                                      onClick={() => openDocument(line.documentId)}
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
                <td className={styles.numCol}>{totals.jobs}</td>
                <td className={styles.numCol}>{money(totals.revenue)}</td>
                <td className={styles.numCol}>{money(totals.salary)}</td>
                <td className={styles.numCol}>{money(totals.companyShare)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
