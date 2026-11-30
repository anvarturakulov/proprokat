import { t } from '@/app/i18n/t';
import { useEffect, useRef } from 'react';
import useSWR from 'swr';
import { useAppContext } from '@/app/context/app.context';
import { defaultDocumentTableItem } from '@/app/context/app.context.helpers.constants';
import { DocSTATUS, DocTableItem, DocumentModel } from '@/app/interfaces/document.interface';
import { ReferenceModel, TypeReference } from '@/app/interfaces/reference.interface';
import { getDataForSwr } from '@/app/service/common/getDataForSwr';
import { getPereodicValueForDate } from '@/app/service/references/getPereodicValueForDate';
import {
  formatGroupedAmount,
  hoursFromMinutes,
  minutesToTime,
  salaryByHours,
  timeToMinutes,
} from '@/app/service/documents/workHours';
import styles from './workHoursTables.module.css';

const domain = process.env.NEXT_PUBLIC_DOMAIN;

const withLineSalary = (
  line: DocTableItem,
  patch: Partial<DocTableItem> = {},
): DocTableItem => {
  const next = { ...line, ...patch };
  const hours = hoursFromMinutes(next.arrivalMinutes, next.departureMinutes);
  next.count = hours;
  next.total = salaryByHours(Number(next.price) || 0, hours, Number(next.hourNorm) || 0);
  return next;
};

export const WorkAttendanceLinesTable = (): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const currentDocument = mainData.document.currentDocument;
  const user = mainData.users?.user;
  const token = user?.token;
  const locked = currentDocument?.docStatus !== DocSTATUS.OPEN;
  const lines = currentDocument?.docTableItems || [];
  const hoursSum = lines.reduce((sum, line) => sum + hoursFromMinutes(line.arrivalMinutes, line.departureMinutes), 0);
  const totalSum = lines.reduce((sum, line) => sum + (Number(line.total) || 0), 0);
  const enterpriseId =
    currentDocument?.enterpriseId ||
    mainData.reference?.selectedEnterpriseId ||
    user?.enterpriseId;
  const dateMs = Number(currentDocument?.date) || 0;
  const dateRef = useRef<number>(dateMs);

  const workersUrl = token
    ? enterpriseId
      ? `${domain}/api/references/byType/${TypeReference.WORKERS}?enterpriseId=${enterpriseId}`
      : `${domain}/api/references/byType/${TypeReference.WORKERS}`
    : null;
  const { data: workers } = useSWR(workersUrl, (url) => getDataForSwr(url, token));
  const workerOptions = ((workers || []) as ReferenceModel[])
    .filter((item) => !item.isFolder && item.typeReference === TypeReference.WORKERS)
    .slice()
    .sort((left, right) => (left.name || '').localeCompare(right.name || ''));

  const updateDocument = (nextLines: DocTableItem[]) => {
    if (!setMainData || !currentDocument?.docValues) return;
    const normalized = nextLines.map((line) => withLineSalary(line));
    const nextHours = normalized.reduce(
      (sum, line) => sum + hoursFromMinutes(line.arrivalMinutes, line.departureMinutes),
      0,
    );
    const nextTotal = normalized.reduce((sum, line) => sum + (Number(line.total) || 0), 0);
    setMainData('currentDocument', {
      ...currentDocument,
      docTableItems: normalized,
      docValues: {
        ...currentDocument.docValues,
        count: Math.round(nextHours * 100) / 100,
        total: nextTotal,
      },
    } as DocumentModel);
  };

  const patchLine = (index: number, patch: Partial<DocTableItem>) => {
    updateDocument(
      lines.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)),
    );
  };

  const fillWorkerPeriodics = async (workerId: number): Promise<{ price: number; hourNorm: number }> => {
    if (!(workerId > 0) || !token || !dateMs) {
      return { price: 0, hourNorm: 0 };
    }
    const [oklad, hourNorm] = await Promise.all([
      getPereodicValueForDate(workerId, 'oklad', dateMs, token, enterpriseId),
      getPereodicValueForDate(workerId, 'hourNorm', dateMs, token, enterpriseId),
    ]);
    return { price: Number(oklad) || 0, hourNorm: Number(hourNorm) || 0 };
  };

  const onWorkerChange = async (index: number, workerId: number) => {
    if (!(workerId > 0)) {
      patchLine(index, { analiticId: 0, price: 0, hourNorm: 0, count: 0, total: 0 });
      return;
    }
    const periodics = await fillWorkerPeriodics(workerId);
    patchLine(index, { analiticId: workerId, ...periodics });
  };

  const lineSalaryIsZero = (line: DocTableItem) =>
    !(Number(line.price) > 0) && !(Number(line.hourNorm) > 0) && !(Number(line.total) > 0);

  const onDepartureChange = async (index: number, rawTime: string) => {
    const line = lines[index];
    if (!line) return;
    const departureMinutes = timeToMinutes(rawTime);
    const workerId = Number(line.analiticId) || 0;
    if (lineSalaryIsZero(line) && workerId > 0) {
      const periodics = await fillWorkerPeriodics(workerId);
      patchLine(index, { departureMinutes, ...periodics });
      return;
    }
    patchLine(index, { departureMinutes });
  };

  useEffect(() => {
    if (dateRef.current === dateMs) return;
    dateRef.current = dateMs;
    if (locked || !token || !dateMs || !currentDocument?.docTableItems?.length) return;
    let cancelled = false;
    const refresh = async () => {
      const nextLines = await Promise.all(
        (currentDocument.docTableItems || []).map(async (line) => {
          const workerId = Number(line.analiticId) || 0;
          if (!(workerId > 0)) return line;
          const periodics = await fillWorkerPeriodics(workerId);
          return { ...line, ...periodics };
        }),
      );
      if (!cancelled) updateDocument(nextLines);
    };
    void refresh();
    return () => {
      cancelled = true;
    };
    // Intentionally only when document date changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateMs, locked, token]);

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div className={styles.title}>{t("Кунлик давомат")}</div>
        <div className={styles.actions}>
          <span className={styles.chip}>{t("Жами")} {hoursSum.toLocaleString('ru-RU')} {t("соат")}</span>
          <span className={styles.chip}>{formatGroupedAmount(totalSum, true)} {t("сум")}</span>
        </div>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t("Ходим")}</th>
              <th className={styles.colTime}>{t("Келди")}</th>
              <th className={styles.colTime}>{t("Кетди")}</th>
              <th className={styles.colSum}>{t("Соат")}</th>
              <th className={styles.colMoney}>{t("Оклад")}</th>
              <th className={styles.colMoney}>{t("Норма соат")}</th>
              <th className={styles.colMoney}>{t("Сумма")}</th>
              <th className={styles.colDel}></th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 && (
              <tr>
                <td className={styles.empty} colSpan={8}>
                  {t("Қаторлар йўқ")}
                </td>
              </tr>
            )}
            {lines.map((line, index) => (
              <tr key={index}>
                <td>
                  <select
                    className={styles.field}
                    value={Number(line.analiticId) || 0}
                    disabled={locked}
                    onChange={(event) => void onWorkerChange(index, Number(event.target.value) || 0)}
                  >
                    <option value={0}>{t("Ходимни танланг")}</option>
                    {workerOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    className={styles.field}
                    type="time"
                    disabled={locked}
                    value={minutesToTime(line.arrivalMinutes)}
                    onChange={(event) =>
                      patchLine(index, { arrivalMinutes: timeToMinutes(event.target.value) })
                    }
                  />
                </td>
                <td>
                  <input
                    className={styles.field}
                    type="time"
                    disabled={locked}
                    value={minutesToTime(line.departureMinutes)}
                    onChange={(event) => void onDepartureChange(index, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      void onDepartureChange(index, event.currentTarget.value);
                    }}
                  />
                </td>
                <td>
                  <input
                    className={`${styles.field} ${styles.hours}`}
                    readOnly
                    value={hoursFromMinutes(line.arrivalMinutes, line.departureMinutes) || ''}
                  />
                </td>
                <td>
                  <input
                    className={`${styles.field} ${styles.hours} ${styles.sum}`}
                    readOnly
                    value={Number(line.price) ? formatGroupedAmount(Number(line.price), true) : ''}
                  />
                </td>
                <td>
                  <input
                    className={`${styles.field} ${styles.hours}`}
                    readOnly
                    value={Number(line.hourNorm) || ''}
                  />
                </td>
                <td>
                  <input
                    className={`${styles.field} ${styles.hours} ${styles.sum}`}
                    readOnly
                    value={Number(line.total) ? formatGroupedAmount(Number(line.total), true) : ''}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className={styles.remove}
                    disabled={locked}
                    title={t("Ўчириш")}
                    onClick={() => updateDocument(lines.filter((_, lineIndex) => lineIndex !== index))}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!locked && (
        <button
          type="button"
          className={styles.add}
          onClick={() =>
            updateDocument([
              ...lines,
              {
                ...defaultDocumentTableItem,
                analiticId: 0,
                count: 0,
                price: 0,
                hourNorm: 0,
                total: 0,
                arrivalMinutes: null,
                departureMinutes: null,
              },
            ])
          }
        >
          <span className={styles.addPlus}>+</span>
          {t("Қатор қўшиш")}
        </button>
      )}
      <div className={styles.note}>
        {t("Сумма = оклад / норма соат × соат. 12:00–13:00 овқат вақти, ҳисобга олинмайди.")}
      </div>
    </div>
  );
};
