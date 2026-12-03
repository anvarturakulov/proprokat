'use client';
import { t } from '@/app/i18n/t';

import { Dispatch, Fragment, SetStateAction, useMemo, useState } from 'react';
import { ConcreteWorkProps } from './concreteWork.props';
import styles from './concreteWork.module.css';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { useAppContext } from '@/app/context/app.context';
import { getDocument } from '@/app/components/journals/journal/helpers/journal.functions';
import { formatDisplayDateOrDash } from '@/app/utils/formatDisplayDate';
import { formatGroupedAmount } from '@/app/service/documents/workHours';

type Job = {
  documentId: number;
  serviceName: string;
  departmentName: string;
  cashName: string;
  revenue: number;
  percent: number;
  salary: number;
  companyShare: number;
  comment: string;
};

type Payment = {
  documentId: number;
  cashName: string;
  amount: number;
  kind: 'salary' | 'advance';
  comment: string;
};

type DayRow = {
  day: string;
  date: number;
  revenue: number;
  salary: number;
  cashReceived: number;
  jobs: Job[];
  payments: Payment[];
};

type WorkerRow = {
  workerId: number;
  workerName: string;
  opening: number;
  accrued: number;
  cashReceived: number;
  closing: number;
  days: DayRow[];
};

type Totals = {
  opening: number;
  accrued: number;
  cashReceived: number;
  closing: number;
  revenue: number;
};

const emptyTotals = (): Totals => ({
  opening: 0,
  accrued: 0,
  cashReceived: 0,
  closing: 0,
  revenue: 0,
});

const num = (value: unknown) => Number(value) || 0;

const normalizeJob = (raw: any): Job => ({
  documentId: num(raw?.documentId),
  serviceName: String(raw?.serviceName ?? ''),
  departmentName: String(raw?.departmentName ?? ''),
  cashName: String(raw?.cashName ?? ''),
  revenue: num(raw?.revenue),
  percent: num(raw?.percent),
  salary: num(raw?.salary),
  companyShare: num(raw?.companyShare),
  comment: String(raw?.comment ?? ''),
});

const normalizePayment = (raw: any): Payment => ({
  documentId: num(raw?.documentId),
  cashName: String(raw?.cashName ?? ''),
  amount: num(raw?.amount),
  kind: raw?.kind === 'advance' ? 'advance' : 'salary',
  comment: String(raw?.comment ?? ''),
});

const normalizeDay = (raw: any): DayRow => ({
  day: String(raw?.day ?? ''),
  date: num(raw?.date),
  revenue: num(raw?.revenue),
  salary: num(raw?.salary),
  cashReceived: num(raw?.cashReceived),
  jobs: Array.isArray(raw?.jobs) ? raw.jobs.map(normalizeJob) : [],
  payments: Array.isArray(raw?.payments) ? raw.payments.map(normalizePayment) : [],
});

const normalizeWorker = (raw: any): WorkerRow => ({
  workerId: num(raw?.workerId),
  workerName: String(raw?.workerName ?? ''),
  opening: num(raw?.opening),
  accrued: num(raw?.accrued),
  cashReceived: num(raw?.cashReceived),
  closing: num(raw?.closing),
  days: Array.isArray(raw?.days) ? raw.days.map(normalizeDay) : [],
});

const signedLabel = (value: number, negativeKey: string, positiveKey: string) => {
  if (value < -0.004) return t(negativeKey);
  if (value > 0.004) return t(positiveKey);
  return t(negativeKey);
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
  const [openWorkers, setOpenWorkers] = useState<Set<number>>(new Set());
  const [openDays, setOpenDays] = useState<Set<string>>(new Set());

  const report = useMemo((): { workers: WorkerRow[]; totals: Totals } => {
    const block = Array.isArray(data)
      ? data.find(
          (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
        )
      : null;
    const raw = block?.values;
    const workers = Array.isArray(raw?.workers) ? raw.workers.map(normalizeWorker) : [];
    const totals = raw?.totals ? {
      opening: num(raw.totals.opening),
      accrued: num(raw.totals.accrued),
      cashReceived: num(raw.totals.cashReceived),
      closing: num(raw.totals.closing),
      revenue: num(raw.totals.revenue),
    } : emptyTotals();
    return { workers, totals };
  }, [data]);

  const workers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return report.workers;
    return report.workers.filter((worker) =>
      worker.workerName.toLowerCase().includes(q),
    );
  }, [report.workers, query]);

  const totals = useMemo(() => {
    if (workers.length === report.workers.length) return report.totals;
    return workers.reduce((acc, worker) => {
      acc.opening += worker.opening;
      acc.accrued += worker.accrued;
      acc.cashReceived += worker.cashReceived;
      acc.closing += worker.closing;
      acc.revenue += worker.days.reduce((sum, day) => sum + day.revenue, 0);
      return acc;
    }, emptyTotals());
  }, [workers, report]);

  const hasLoaded = Array.isArray(data)
    ? data.some(
        (item: { reportType?: string }) => item?.reportType === 'ConcreteWork',
      )
    : false;

  const toggleSet = (
    setter: Dispatch<SetStateAction<Set<string>>>,
    key: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleWorker = (id: number) => {
    setOpenWorkers((prev) => {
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

  const money = (value: number) => formatGroupedAmount(Math.abs(value));

  const balanceCell = (
    value: number,
    negativeKey: string,
    positiveKey: string,
  ) => (
    <div>
      <div>{money(value)}</div>
      <div className={styles.hint}>{signedLabel(value, negativeKey, positiveKey)}</div>
    </div>
  );

  return (
    <div className={`${styles.container} ${className || ''}`} {...props}>
      <div className={styles.title}>
        {t("Бетон ишлари")}
        {enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {t("Ходимни очинг — кунлар. Кунни очинг — ишлар ва касса")}
      </div>

      <div className={styles.toolbar}>
        <input
          className={styles.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("Ходим бўйича қидириш")}
        />
      </div>

      {!hasLoaded ? null : workers.length === 0 ? (
        <div className={styles.empty}>
          {report.workers.length === 0
            ? t("Бетон ишлари ҳужжатлари йўқ")
            : t("Топилмади")}
        </div>
      ) : (
        <div className={styles.tableWrap} data-report-scroll>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.nameCol}>{t("Ходим")}</th>
                <th className={styles.numCol}>{t("Бошланғич")}</th>
                <th className={styles.numCol}>{t("Ҳисобланган иш ҳақи")}</th>
                <th className={styles.numCol}>{t("Кассадан олинган")}</th>
                <th className={styles.numCol}>{t("Охирги қолдиқ")}</th>
              </tr>
            </thead>
            <tbody>
              {workers.map((worker) => {
                const opened = openWorkers.has(worker.workerId);
                return (
                  <Fragment key={worker.workerId}>
                    <tr>
                      <td className={styles.nameCol}>
                        <button
                          type="button"
                          className={styles.hoursBtn}
                          onClick={() => toggleWorker(worker.workerId)}
                        >
                          {worker.workerName || `#${worker.workerId}`}
                        </button>
                      </td>
                      <td className={styles.numCol}>
                        {balanceCell(worker.opening, "Аванс", "Қарз")}
                      </td>
                      <td className={styles.numCol}>{money(worker.accrued)}</td>
                      <td className={styles.numCol}>{money(worker.cashReceived)}</td>
                      <td className={styles.numCol}>
                        {balanceCell(worker.closing, "Аванс қолди", "Тўлашга")}
                      </td>
                    </tr>
                    {opened && (
                      <tr>
                        <td className={styles.detailsCell} colSpan={5}>
                          <table className={styles.innerTable}>
                            <thead>
                              <tr>
                                <th>{t("Сана")}</th>
                                <th>{t("Даромад")}</th>
                                <th>{t("Ҳисобланган иш ҳақи")}</th>
                                <th>{t("Кассадан олинган")}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {worker.days.map((day) => {
                                const dayKey = `${worker.workerId}:${day.day}`;
                                const dayOpen = openDays.has(dayKey);
                                return (
                                  <Fragment key={dayKey}>
                                    <tr>
                                      <td>
                                        <button
                                          type="button"
                                          className={styles.hoursBtn}
                                          onClick={() => toggleSet(setOpenDays, dayKey)}
                                        >
                                          {formatDisplayDateOrDash(day.date)}
                                        </button>
                                      </td>
                                      <td className={styles.numCol}>{money(day.revenue)}</td>
                                      <td className={styles.numCol}>{money(day.salary)}</td>
                                      <td className={styles.numCol}>{money(day.cashReceived)}</td>
                                    </tr>
                                    {dayOpen && (
                                      <tr>
                                        <td className={styles.detailsCell} colSpan={4}>
                                          {day.jobs.length > 0 && (
                                            <table className={styles.innerTable}>
                                              <thead>
                                                <tr>
                                                  <th>{t("Хизмат")}</th>
                                                  <th>{t("Бўлим")}</th>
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
                                                {day.jobs.map((job) => (
                                                  <tr key={`job-${job.documentId}`}>
                                                    <td>{job.serviceName || '—'}</td>
                                                    <td>{job.departmentName || '—'}</td>
                                                    <td>{job.cashName || '—'}</td>
                                                    <td className={styles.numCol}>{money(job.revenue)}</td>
                                                    <td className={styles.numCol}>{job.percent}</td>
                                                    <td className={styles.numCol}>{money(job.salary)}</td>
                                                    <td className={styles.numCol}>{money(job.companyShare)}</td>
                                                    <td>{job.comment || '—'}</td>
                                                    <td className={styles.numCol}>
                                                      <button
                                                        type="button"
                                                        className={styles.docLink}
                                                        onClick={() => openDocument(job.documentId)}
                                                      >
                                                        № {job.documentId}
                                                      </button>
                                                    </td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                          )}
                                          {day.payments.length > 0 && (
                                            <table className={styles.innerTable}>
                                              <thead>
                                                <tr>
                                                  <th>{t("Тури")}</th>
                                                  <th>{t("Касса")}</th>
                                                  <th>{t("Сумма")}</th>
                                                  <th>{t("Изоҳ")}</th>
                                                  <th>{t("Ҳужжат")}</th>
                                                </tr>
                                              </thead>
                                              <tbody>
                                                {day.payments.map((payment, index) => (
                                                  <tr key={`pay-${payment.documentId}-${index}`}>
                                                    <td>
                                                      {payment.kind === 'advance'
                                                        ? t("Аванс")
                                                        : t("Иш ҳақи")}
                                                    </td>
                                                    <td>{payment.cashName || '—'}</td>
                                                    <td className={styles.numCol}>{money(payment.amount)}</td>
                                                    <td>{payment.comment || '—'}</td>
                                                    <td className={styles.numCol}>
                                                      <button
                                                        type="button"
                                                        className={styles.docLink}
                                                        onClick={() => openDocument(payment.documentId)}
                                                      >
                                                        № {payment.documentId}
                                                      </button>
                                                    </td>
                                                  </tr>
                                                ))}
                                              </tbody>
                                            </table>
                                          )}
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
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
                <td className={styles.numCol}>
                  {balanceCell(totals.opening, "Аванс", "Қарз")}
                </td>
                <td className={styles.numCol}>{money(totals.accrued)}</td>
                <td className={styles.numCol}>{money(totals.cashReceived)}</td>
                <td className={styles.numCol}>
                  {balanceCell(totals.closing, "Аванс қолди", "Тўлашга")}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
