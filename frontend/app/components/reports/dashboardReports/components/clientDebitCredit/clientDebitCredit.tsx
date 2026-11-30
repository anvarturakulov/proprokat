'use client';
import { t } from '@/app/i18n/t';

import { useMemo, useState } from 'react';
import { ClientDebitCreditProps } from './clientDebitCredit.props';
import styles from './clientDebitCredit.module.css';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { numberValue } from '@/app/service/common/converters';

type PartyMode = 'clients' | 'suppliers';

type Row = {
  id: number;
  name: string;
  debit: number;
  credit: number;
  hasOpenRental: boolean;
  openRentalQty: number;
};

type ReportValues = {
  clients: Row[];
  suppliers: Row[];
};

const emptyValues = (): ReportValues => ({ clients: [], suppliers: [] });

const shownAmount = (value: number) => Math.round(value * 10) / 10;

const hasVisibleBalance = (row: Row) =>
  shownAmount(row.debit) !== 0 || shownAmount(row.credit) !== 0;

const normalizeRow = (raw: any): Row => ({
  id: Number(raw?.id) || 0,
  name: String(raw?.name ?? ''),
  debit: Number(raw?.debit) || 0,
  credit: Number(raw?.credit) || 0,
  hasOpenRental: Boolean(raw?.hasOpenRental),
  openRentalQty: Number(raw?.openRentalQty) || 0,
});

export const ClientDebitCredit = ({
  className,
  data,
  ...props
}: ClientDebitCreditProps): JSX.Element => {
  const enterpriseName = useEnterpriseName();
  const [mode, setMode] = useState<PartyMode>('clients');
  const [query, setQuery] = useState('');

  const values: ReportValues = useMemo(() => {
    const block = Array.isArray(data)
      ? data.find(
          (item: { reportType?: string }) =>
            item?.reportType === 'ClientDebitCredit',
        )
      : null;
    const raw = block?.values;
    if (!raw || typeof raw !== 'object') return emptyValues();
    return {
      clients: Array.isArray(raw.clients) ? raw.clients.map(normalizeRow) : [],
      suppliers: Array.isArray(raw.suppliers)
        ? raw.suppliers.map(normalizeRow)
        : [],
    };
  }, [data]);

  const source = mode === 'clients' ? values.clients : values.suppliers;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source
      .filter(hasVisibleBalance)
      .filter((row) => !q || row.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  }, [source, query]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => {
          acc.debit += row.debit;
          acc.credit += row.credit;
          if (row.hasOpenRental) acc.rental += 1;
          return acc;
        },
        { debit: 0, credit: 0, rental: 0 },
      ),
    [rows],
  );

  const hasLoaded = Array.isArray(data)
    ? data.some(
        (item: { reportType?: string }) =>
          item?.reportType === 'ClientDebitCredit',
      )
    : false;

  const showRental = mode === 'clients';

  return (
    <div className={`${styles.container} ${className || ''}`} {...props}>
      <div className={styles.title}>
        {t("Дебитор / кредитор")}
        {enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {showRental
          ? t("Ижарада — очиқ партия, бу мижозларга қарз бўйича қўнғироқ қилманг")
          : t("Таъминотчилар бўйича қолдиқ")}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <button
            type="button"
            className={`${styles.filterBtn} ${mode === 'clients' ? styles.filterBtnActive : ''}`}
            onClick={() => setMode('clients')}
          >
            {t("Мижозлар")}
          </button>
          <button
            type="button"
            className={`${styles.filterBtn} ${mode === 'suppliers' ? styles.filterBtnActive : ''}`}
            onClick={() => setMode('suppliers')}
          >
            {t("Таъминотчилар")}
          </button>
        </div>
        <input
          className={styles.search}
          value={query}
          placeholder={t("Номи бўйича қидирув")}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className={styles.summary}>
        <div className={styles.summaryCard}>
          <div className={styles.summaryLabel}>{t("Сони")}</div>
          <div className={styles.summaryValue}>{rows.length}</div>
        </div>
        <div className={styles.summaryCard}>
          <div className={styles.summaryLabel}>{t("Дебет")}</div>
          <div className={styles.summaryValue}>{numberValue(totals.debit)}</div>
        </div>
        <div className={styles.summaryCard}>
          <div className={styles.summaryLabel}>{t("Кредит")}</div>
          <div className={styles.summaryValue}>{numberValue(totals.credit)}</div>
        </div>
        {showRental ? (
          <div className={styles.summaryCard}>
            <div className={styles.summaryLabel}>{t("Ижарада")}</div>
            <div className={styles.summaryValue}>{totals.rental}</div>
          </div>
        ) : null}
      </div>

      {!hasLoaded ? (
        <div className={styles.empty}>{t("Маълумот юкланмади")}</div>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>{t("Маълумот топилмади")}</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.numCol}>№</th>
                <th className={styles.nameCol}>{t("Номи")}</th>
                <th className={styles.amountCol}>{t("Дебет")}</th>
                <th className={styles.amountCol}>{t("Кредит")}</th>
                {showRental ? <th className={styles.rentalCol}>{t("Ижара")}</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={`${row.id}-${index}`}
                  className={row.hasOpenRental ? styles.rentalRow : undefined}
                >
                  <td className={styles.numCol}>{index + 1}</td>
                  <td className={styles.nameCol}>{row.name}</td>
                  <td className={styles.amountCol}>
                    {row.debit ? numberValue(row.debit) : ''}
                  </td>
                  <td className={styles.amountCol}>
                    {row.credit ? numberValue(row.credit) : ''}
                  </td>
                  {showRental ? (
                    <td className={styles.rentalCol}>
                      {row.hasOpenRental ? (
                        <span
                          className={styles.badge}
                          title={t("Очиқ партия — қўнғироқ қилманг")}
                        >
                          {t("Ижарада")} {numberValue(row.openRentalQty)}
                        </span>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={styles.footer}>
                <td />
                <td className={styles.nameCol}>{t("Жами")}</td>
                <td className={styles.amountCol}>{numberValue(totals.debit)}</td>
                <td className={styles.amountCol}>{numberValue(totals.credit)}</td>
                {showRental ? <td /> : null}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
