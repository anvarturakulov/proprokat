'use client';
import { t } from '@/app/i18n/t';
import { useLang } from '@/app/i18n/LanguageProvider';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import cn from 'classnames';
import { ClientCollectionProps } from './clientCollection.props';
import styles from './clientCollection.module.css';
import { ClientDetails } from './clientDetails';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { useAppContext } from '@/app/context/app.context';
import {
  ClientCollectionDetailsResponse,
  ClientCollectionResponse,
  ClientCollectionRow,
  getClientCollection,
  getClientCollectionDetails,
} from '@/app/service/reports/getClientCollection';
import { numberValue } from '@/app/service/common/converters';
import { formatDisplayDateTime } from '@/app/utils/formatDisplayDate';
import {
  formatDateTimeForInput,
  parseDateTimeInputValue,
} from '@/app/utils/datetimeInput';
import { isGlobalRole } from '@/app/utils/roleHelpers';

type DetailsState = {
  data?: ClientCollectionDetailsResponse;
  error?: string;
};

/** Ключ перевода или текст сервера: переводится при отрисовке, чтобы следовать за языком. */
const errorText = (error: unknown): string => {
  const message = (error as { response?: { data?: { message?: unknown } } })
    ?.response?.data?.message;
  if (typeof message === 'string' && message) return message;
  return 'Маълумот юклашда хатолик юз берди';
};

const digits = (value: string) => value.replace(/\D/g, '');

// По телефону ищем только номер: цифры из «блок 2» не должны цеплять чужие номера
const PHONE_QUERY = /^[\d\s()+-]+$/;

const matches = (row: ClientCollectionRow, query: string): boolean => {
  if (!query) return true;
  if (row.clientName.toLowerCase().includes(query)) return true;
  const queryDigits = digits(query);
  return (
    PHONE_QUERY.test(query) &&
    queryDigits !== '' &&
    row.phones.some((phone) => digits(phone).includes(queryDigits))
  );
};

const balanceClass = (balance: number) =>
  cn(styles.amount, {
    [styles.debt]: balance > 0,
    [styles.advance]: balance < 0,
  });

export const ClientCollection = ({
  className,
  ...props
}: ClientCollectionProps): JSX.Element => {
  useLang();
  const { mainData } = useAppContext();
  const { selectedEnterpriseId } = mainData.report;
  const { user } = mainData.users;
  const token = user?.token || '';
  const enterpriseName = useEnterpriseName();

  const canSelectEnterprise =
    Boolean(user?.role && isGlobalRole(user.role)) || user?.superKassir === true;
  const rawEnterpriseId: unknown = canSelectEnterprise
    ? selectedEnterpriseId
    : user?.enterpriseId;
  const enterpriseId = Number(
    typeof rawEnterpriseId === 'object' && rawEnterpriseId !== null
      ? (rawEnterpriseId as { id?: number }).id
      : rawEnterpriseId,
  ) || 0;

  // null — «сейчас»: время берётся в момент загрузки
  const [customAsOf, setCustomAsOf] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [report, setReport] = useState<ClientCollectionResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [details, setDetails] = useState<Record<number, DetailsState>>({});
  // Ответы на запросы прошлой загрузки отбрасываются
  const generation = useRef(0);

  const reset = () => {
    generation.current += 1;
    setReport(null);
    setError(null);
    setLoading(false);
    setExpanded(new Set());
    setDetails({});
  };

  useEffect(reset, [enterpriseId, customAsOf]);

  const load = async () => {
    if (!token) return;
    if (!enterpriseId) {
      setError('Корхонани танланг');
      return;
    }
    const now = Date.now();
    const chosen = customAsOf ? parseDateTimeInputValue(customAsOf) : now;
    if (!chosen) {
      setError('Сана ва вақтни танланг');
      return;
    }

    reset();
    const request = generation.current;
    setLoading(true);
    try {
      const data = await getClientCollection(
        Math.max(chosen, now),
        enterpriseId,
        token,
      );
      if (request === generation.current) setReport(data);
    } catch (e) {
      if (request === generation.current) setError(errorText(e));
    } finally {
      if (request === generation.current) setLoading(false);
    }
  };

  const loadDetails = async (clientId: number, asOf: number) => {
    const request = generation.current;
    const save = (state: DetailsState) => {
      if (request !== generation.current) return;
      setDetails((current) => ({ ...current, [clientId]: state }));
    };
    save({});
    try {
      save({
        data: await getClientCollectionDetails(
          asOf,
          enterpriseId,
          clientId,
          token,
        ),
      });
    } catch (e) {
      save({ error: errorText(e) });
    }
  };

  const toggle = (clientId: number) => {
    const next = new Set(expanded);
    if (next.has(clientId)) {
      next.delete(clientId);
    } else {
      next.add(clientId);
      const state = details[clientId];
      if (report && (!state || state.error)) {
        loadDetails(clientId, report.asOf);
      }
    }
    setExpanded(next);
  };

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (report?.clients ?? []).filter((row) => matches(row, query));
  }, [report, search]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => {
          if (row.balance > 0) acc.debt += row.balance;
          else acc.advance -= row.balance;
          acc.rentOnHand += row.rentOnHand;
          acc.toDemand += row.toDemand;
          return acc;
        },
        { debt: 0, advance: 0, rentOnHand: 0, toDemand: 0 },
      ),
    [rows],
  );

  return (
    <div className={cn(styles.container, className)} {...props}>
      <div className={styles.title}>
        {t('Мижозлардан ундириш')}
        {enterpriseId && enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {report
          ? `${t('Ижара ҳисоби вақти')}: ${formatDisplayDateTime(report.asOf)}. ${t('Қарз — ҳозирги ҳолатга.')}`
          : t('Мижоз қарзи ва қўлидаги ускуналар ижараси')}
      </div>

      <div className={styles.filters}>
        <label className={styles.dateLabel}>
          {t('Ижарани шу вақтгача ҳисоблаш')}
          <input
            type="datetime-local"
            className={styles.input}
            value={customAsOf ?? formatDateTimeForInput(Date.now())}
            min={formatDateTimeForInput(Date.now())}
            onChange={(event) => setCustomAsOf(event.target.value || null)}
          />
        </label>
        <input
          className={cn(styles.input, styles.search)}
          value={search}
          placeholder={t('Номи ёки телефон бўйича қидирув')}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button
          type="button"
          className={styles.loadButton}
          onClick={load}
          disabled={loading}
        >
          {loading ? t('Юкланмокда...') : t('ОК')}
        </button>
      </div>

      {error && <div className={styles.error}>{t(error)}</div>}

      {report && rows.length === 0 && (
        <div className={styles.note}>{t('Маълумот топилмади')}</div>
      )}

      {report && rows.length > 0 && (
        <>
          <div className={styles.summary}>
            {[
              { label: t('Мижозлар сони'), value: rows.length },
              { label: t('Жами қарз'), value: totals.debt },
              { label: t('Жами аванс'), value: totals.advance },
              { label: t('Қўлдаги ижара'), value: totals.rentOnHand },
              { label: t('Талаб қилинади'), value: totals.toDemand },
            ].map((card) => (
              <div key={card.label} className={styles.summaryCard}>
                <div className={styles.summaryLabel}>{card.label}</div>
                <div className={styles.summaryValue}>{numberValue(card.value)}</div>
              </div>
            ))}
          </div>

          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>№</th>
                  <th>{t('Мижоз')}</th>
                  <th>{t('Телефон')}</th>
                  <th>{t('Қарз (+) / аванс (−)')}</th>
                  <th>{t('Қўлдаги ижара')}</th>
                  <th>{t('Талаб қилинади')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const isOpen = expanded.has(row.clientId);
                  const state = details[row.clientId];
                  return (
                    <Fragment key={row.clientId}>
                      <tr
                        className={cn(styles.clientRow, { [styles.clientRowOpen]: isOpen })}
                        onClick={() => toggle(row.clientId)}
                      >
                        <td className={styles.index}>{index + 1}</td>
                        <td>
                          <button
                            type="button"
                            className={styles.nameButton}
                            aria-expanded={isOpen}
                          >
                            {isOpen ? '▾' : '▸'} {row.clientName}
                          </button>
                        </td>
                        <td>
                          {row.phones.map((phone) => (
                            <a
                              key={phone}
                              className={styles.phone}
                              href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                              onClick={(event) => event.stopPropagation()}
                            >
                              {phone}
                            </a>
                          ))}
                        </td>
                        <td className={balanceClass(row.balance)}>
                          {numberValue(row.balance)}
                        </td>
                        <td className={styles.amount}>
                          {row.toolsQty ? numberValue(row.rentOnHand) : ''}
                        </td>
                        <td className={cn(styles.amount, styles.strong)}>
                          {numberValue(row.toDemand)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={6} className={styles.detailsCell}>
                            {state?.data ? (
                              <ClientDetails details={state.data} />
                            ) : state?.error ? (
                              <div className={styles.error}>{t(state.error)}</div>
                            ) : (
                              <div className={styles.note}>
                                {t('Маълумот юкланмокда...')}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
