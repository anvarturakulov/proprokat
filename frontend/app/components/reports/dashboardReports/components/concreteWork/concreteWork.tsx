'use client';
import { t } from '@/app/i18n/t';

import { useMemo, useState } from 'react';
import { ConcreteWorkProps } from './concreteWork.props';
import styles from './concreteWork.module.css';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { useAppContext } from '@/app/context/app.context';
import { getDocument } from '@/app/components/journals/journal/helpers/journal.functions';
import { formatDisplayDateOrDash } from '@/app/utils/formatDisplayDate';
import { formatGroupedAmount } from '@/app/service/documents/workHours';

type Job = {
  documentId: number;
  date: number;
  serviceName: string;
  revenue: number;
  percent: number;
  salary: number;
  comment: string;
};

type Payment = {
  documentId: number;
  date: number;
  cashName: string;
  amount: number;
  kind: 'salary' | 'advance';
  comment: string;
};

type RegisterRow = {
  key: string;
  date: number;
  kind: 'job' | 'salary' | 'advance';
  title: string;
  revenue: number;
  accrued: number;
  cash: number;
  comment: string;
  documentId: number;
};

type WorkerRow = {
  workerId: number;
  workerName: string;
  opening: number;
  closing: number;
  register: RegisterRow[];
};

const num = (value: unknown) => Number(value) || 0;

const balanceText = (value: number): string => {
  const amount = formatGroupedAmount(Math.abs(value));
  if (value < -0.004) return `${amount} (${t("Аванс")})`;
  if (value > 0.004) return `${amount} (${t("Тўлашга")})`;
  return amount;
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

  const workers = useMemo((): WorkerRow[] => {
    const block = Array.isArray(data)
      ? data.find(
          (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
        )
      : null;
    const rawWorkers = Array.isArray(block?.values?.workers) ? block.values.workers : [];

    return rawWorkers.map((raw: any) => {
      const register: RegisterRow[] = [];
      const days = Array.isArray(raw?.days) ? raw.days : [];
      for (const day of days) {
        const date = num(day?.date);
        for (const job of Array.isArray(day?.jobs) ? day.jobs : []) {
          register.push({
            key: `job-${job?.documentId}`,
            date,
            kind: 'job',
            title: String(job?.serviceName || ''),
            revenue: num(job?.revenue),
            accrued: num(job?.salary),
            cash: 0,
            comment: String(job?.comment || ''),
            documentId: num(job?.documentId),
          });
        }
        for (const [index, payment] of (Array.isArray(day?.payments) ? day.payments : []).entries()) {
          register.push({
            key: `pay-${payment?.documentId}-${index}`,
            date,
            kind: payment?.kind === 'advance' ? 'advance' : 'salary',
            title: '',
            revenue: 0,
            accrued: 0,
            cash: num(payment?.amount),
            comment: String(payment?.cashName || payment?.comment || ''),
            documentId: num(payment?.documentId),
          });
        }
      }
      register.sort((a, b) => a.date - b.date || a.documentId - b.documentId);
      return {
        workerId: num(raw?.workerId),
        workerName: String(raw?.workerName ?? ''),
        opening: num(raw?.opening),
        closing: num(raw?.closing),
        register,
      };
    });
  }, [data]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workers;
    return workers.filter((worker) => worker.workerName.toLowerCase().includes(q));
  }, [workers, query]);

  const hasLoaded = Array.isArray(data)
    ? data.some(
        (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
      )
    : false;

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
        {t("Ходим, бошланғич қолдиқ, реестр ва 67-ҳисоб қолдиғи")}
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ходим бўйича қидириш")}
        />
      </div>

      {!hasLoaded ? null : visible.length === 0 ? (
        <div className={styles.empty}>
          {workers.length === 0
            ? t("Бетон ишлари ҳужжатлари йўқ")
            : t("Топилмади")}
        </div>
      ) : (
        visible.map((worker) => (
          <section key={worker.workerId} className={styles.worker}>
            <div className={styles.workerName}>
              {worker.workerName || `#${worker.workerId}`}
            </div>
            <div className={styles.balanceLine}>
              {t("Бошланғич қолдиқ")}: <b>{balanceText(worker.opening)}</b>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{t("Сана")}</th>
                    <th className={styles.nameCol}>{t("Операция")}</th>
                    <th className={styles.numCol}>{t("Даромад")}</th>
                    <th className={styles.numCol}>{t("Ҳисобланган иш ҳақи")}</th>
                    <th className={styles.numCol}>{t("Кассадан олинган")}</th>
                    <th>{t("Изоҳ")}</th>
                    <th>{t("Ҳужжат")}</th>
                  </tr>
                </thead>
                <tbody>
                  {worker.register.map((row) => (
                    <tr key={row.key}>
                      <td className={styles.numCol}>{formatDisplayDateOrDash(row.date)}</td>
                      <td className={styles.nameCol}>
                        {row.kind === 'advance'
                          ? t("Аванс")
                          : row.kind === 'salary'
                            ? t("Иш ҳақи")
                            : row.title || '—'}
                      </td>
                      <td className={styles.numCol}>{row.revenue ? money(row.revenue) : ''}</td>
                      <td className={styles.numCol}>{row.accrued ? money(row.accrued) : ''}</td>
                      <td className={styles.numCol}>{row.cash ? money(row.cash) : ''}</td>
                      <td>{row.comment || ''}</td>
                      <td className={styles.numCol}>
                        <button
                          type="button"
                          className={styles.docLink}
                          onClick={() => openDocument(row.documentId)}
                        >
                          № {row.documentId}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.balanceLine}>
              {t("67-ҳисоб қолдиғи")}: <b>{balanceText(worker.closing)}</b>
            </div>
          </section>
        ))
      )}
    </div>
  );
};
