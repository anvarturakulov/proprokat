'use client';

import { useMemo } from 'react';
import { t } from '@/app/i18n/t';
import { numberValue } from '@/app/service/common/converters';
import { formatDisplayDateOrDash } from '@/app/utils/formatDisplayDate';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { DailyBriefProps } from './dailyBrief.props';
import styles from './dailyBrief.module.css';

type PartyRow = {
  id: number;
  name: string;
  debit: number;
  credit: number;
  openRentalQty: number;
  rentOnHand: number;
  toDemand: number;
};

type WarehouseRow = {
  id: number;
  name: string;
  qty: number;
  sum: number;
};

type WarehouseGroup = {
  schet: string;
  qty: number;
  sum: number;
  rows: WarehouseRow[];
};

type ToolRow = {
  clientId: number;
  clientName: string;
  toolId: number;
  toolName: string;
  openQty: number;
  transferDocId: number;
  settlementDate: number;
  daysOut: number;
  billedUnits: number;
  rentBasis: string;
  tariff: number;
  rentSum: number;
  partnerCostSum: number;
  isSublease: boolean;
  partnerName: string;
};

type OrderRow = {
  id: number;
  clientName: string;
  daysWaiting: number;
  status: string;
  qtyTotal: number;
  warehouseName: string;
};

type OpenDocRow = {
  id: number;
  date: number;
  documentType: string;
  status: string;
  partyName: string;
};

type Money = {
  startBalance: number;
  endBalance: number;
  incomeFromClients: number;
  incomeFromDepartments: number;
  outForZP: number;
  outForCharges: number;
  outForSuppliers: number;
  outForDepartments: number;
  outForFounders: number;
  expectedEndBalance: number;
  checkDiff: number;
};

type RentalOps = {
  issuedQty: number;
  issuedDocs: number;
  returnedQty: number;
  returnedDocs: number;
  rentalIncome: number;
  salesIncome: number;
};

type CashDeskRow = {
  id: number;
  name: string;
  kind: string;
  amount: number;
};

type WorkerRow = {
  id: number;
  name: string;
  salaryOwed: number;
  accountable: number;
};

type BriefValues = {
  asOf: number;
  header: {
    cash: number;
    bank: number;
    debtors: number;
    creditors: number;
    toolsWarehouseQty: number;
    toolsWarehouseSum: number;
    toolsAtClientQty: number;
    rentOnHand: number;
    toDemand: number;
    ordersCount: number;
    openDocsCount: number;
  };
  money: Money;
  cashDesks: CashDeskRow[];
  rentalOps: RentalOps;
  clients: PartyRow[];
  suppliers: PartyRow[];
  workers: WorkerRow[];
  warehouseName: string;
  warehouseGroups: WarehouseGroup[];
  toolsAtClient: ToolRow[];
  orders: OrderRow[];
  openDocs: {
    total: number;
    hidden: number;
    rows: OpenDocRow[];
  };
};

const DOC_LABELS: Record<string, string> = {
  OrderToolsToClient: 'Буюртма',
  TransferToolsToClient: 'Узатиш',
  ReceiveToolsFromClient: 'Олиш',
  TransferSubleaseToolsToClient: 'Субаренда топшириш',
  ReceiveSubleaseToolsFromClient: 'Субаренда қайтариш',
  ComeTools: 'Ускуна кирими',
  MoveTools: 'Ускуна силжиши',
  LeaveTools: 'Ускуна чикими',
  SaleTools: 'Ускуна сотуви',
  SaleProd: 'Махсулот сотуви',
  SaleMaterial: 'Хом ашё сотуви',
  ComeProduct: 'Махсулот кирими',
  LeaveProd: 'Махсулот чикими',
  ComeMaterial: 'Хом ашё кирими',
  MoveMaterial: 'Хом ашё силжиши',
  LeaveMaterial: 'Хом ашё чикими',
  LeaveOnlyOneMaterial: 'Хом ашё чикими (1 та материал)',
  ComeTovar: 'Товар кирими',
  LeaveTovar: 'Товар чикими',
  SaleTovar: 'Товар сотуви',
  ReturnTovarFromClient: 'Товарнинг қайтиши',
  ComeOS: 'Асосий восита кирими',
  MoveOS: 'Асосий восита силжиши',
  LeaveOS: 'Асосий восита чикими',
  SaleOS: 'Асосий восита сотуви',
  AmortizasiyaOS: 'Амортизация ОС',
  ComeHalfstuff: 'Я.Т.М кирими',
  LeaveHalfstuff: 'Я.Т.М чикими',
  MoveHalfstuff: 'Я.Т.М силжиши',
  ComeCashFromClients: 'Пул кирими',
  MoveCash: 'Пул силжиши',
  LeaveCash: 'Пул харажати',
  Advance: 'Аванс',
  ZpCalculate: 'Иш хаки хисоби',
  WorkAttendance: 'Кунлик давомат',
  ServicesFromPartners: 'Олинган хизматлар',
  ServicesToClients: 'Кўрсатилган хизматлар',
  ConcreteWork: 'Бетон ишлари',
  TakeProfit: 'Фойда таксимоти',
};

const CASH_KIND_LABELS: Record<string, string> = {
  CASH: 'Касса',
  PLASTIK: 'Пластик',
  BANK: 'Ҳисоб рақам',
  OTHER: 'Бошқа',
};

const SCHET_LABELS: Record<string, string> = {
  S10: 'Хом ашё',
  S28: 'Махсулот',
  S21: 'Ярим тайёр',
  S29: 'Товар',
  S11: 'Ускуналар',
};

const RENT_BASIS_LABELS: Record<string, string> = {
  day: 'кун',
  hour: 'соат',
  legacy: 'соат',
};

const emptyMoney = (): Money => ({
  startBalance: 0,
  endBalance: 0,
  incomeFromClients: 0,
  incomeFromDepartments: 0,
  outForZP: 0,
  outForCharges: 0,
  outForSuppliers: 0,
  outForDepartments: 0,
  outForFounders: 0,
  expectedEndBalance: 0,
  checkDiff: 0,
});

const emptyOps = (): RentalOps => ({
  issuedQty: 0,
  issuedDocs: 0,
  returnedQty: 0,
  returnedDocs: 0,
  rentalIncome: 0,
  salesIncome: 0,
});

const emptyValues = (): BriefValues => ({
  asOf: 0,
  header: {
    cash: 0,
    bank: 0,
    debtors: 0,
    creditors: 0,
    toolsWarehouseQty: 0,
    toolsWarehouseSum: 0,
    toolsAtClientQty: 0,
    rentOnHand: 0,
    toDemand: 0,
    ordersCount: 0,
    openDocsCount: 0,
  },
  money: emptyMoney(),
  cashDesks: [],
  rentalOps: emptyOps(),
  clients: [],
  suppliers: [],
  workers: [],
  warehouseName: '',
  warehouseGroups: [],
  toolsAtClient: [],
  orders: [],
  openDocs: { total: 0, hidden: 0, rows: [] },
});

const num = (value: unknown) => Number(value) || 0;

const formatDate = (value: number) => formatDisplayDateOrDash(value);

const partyRow = (raw: any): PartyRow => ({
  id: num(raw?.id),
  name: String(raw?.name ?? ''),
  debit: num(raw?.debit),
  credit: num(raw?.credit),
  openRentalQty: num(raw?.openRentalQty),
  rentOnHand: num(raw?.rentOnHand),
  toDemand: num(raw?.toDemand),
});

const orderStatusLabel = (status: string) => {
  if (status === 'ready') return t('Омборда етарли');
  if (status === 'missingStock') return t('Омборда етарли эмас');
  if (status === 'transferDraft') return t('Узатиш қораламаси');
  return status || '—';
};

const orderStatusClass = (status: string) => {
  if (status === 'ready') return styles.badgeReady;
  if (status === 'missingStock') return styles.badgeWait;
  if (status === 'transferDraft') return styles.badgeDraft;
  return '';
};

const docStatusLabel = (status: string) => {
  if (status === 'PENDING') return t('Кутилмоқда');
  if (status === 'OPEN') return t('Қоралама');
  return status || '—';
};

export const DailyBrief = ({
  className,
  data,
  ...props
}: DailyBriefProps): JSX.Element => {
  const enterpriseName = useEnterpriseName();

  const values = useMemo(() => {
    const block = Array.isArray(data)
      ? data.find((item: { reportType?: string }) => item?.reportType === 'DailyBrief')
      : null;
    const raw = block?.values;
    if (!raw || typeof raw !== 'object') return emptyValues();
    const header = raw.header || {};
    const money = raw.money || {};
    return {
      asOf: num(raw.asOf),
      header: {
        cash: num(header.cash),
        bank: num(header.bank),
        debtors: num(header.debtors),
        creditors: num(header.creditors),
        toolsWarehouseQty: num(header.toolsWarehouseQty),
        toolsWarehouseSum: num(header.toolsWarehouseSum),
        toolsAtClientQty: num(header.toolsAtClientQty),
        rentOnHand: num(header.rentOnHand),
        toDemand: num(header.toDemand),
        ordersCount: num(header.ordersCount),
        openDocsCount: num(header.openDocsCount),
      },
      money: {
        startBalance: num(money.startBalance),
        endBalance: num(money.endBalance),
        incomeFromClients: num(money.incomeFromClients),
        incomeFromDepartments: num(money.incomeFromDepartments),
        outForZP: num(money.outForZP),
        outForCharges: num(money.outForCharges),
        outForSuppliers: num(money.outForSuppliers),
        outForDepartments: num(money.outForDepartments),
        outForFounders: num(money.outForFounders),
        expectedEndBalance: num(money.expectedEndBalance),
        checkDiff: num(money.checkDiff),
      },
      cashDesks: Array.isArray(raw.cashDesks) ? raw.cashDesks : [],
      rentalOps: {
        issuedQty: num(raw.rentalOps?.issuedQty),
        issuedDocs: num(raw.rentalOps?.issuedDocs),
        returnedQty: num(raw.rentalOps?.returnedQty),
        returnedDocs: num(raw.rentalOps?.returnedDocs),
        rentalIncome: num(raw.rentalOps?.rentalIncome),
        salesIncome: num(raw.rentalOps?.salesIncome),
      },
      clients: Array.isArray(raw.clients) ? raw.clients.map(partyRow) : [],
      suppliers: Array.isArray(raw.suppliers) ? raw.suppliers.map(partyRow) : [],
      workers: Array.isArray(raw.workers) ? raw.workers : [],
      warehouseName: String(raw.warehouseName || ''),
      warehouseGroups: Array.isArray(raw.warehouseGroups) ? raw.warehouseGroups : [],
      toolsAtClient: Array.isArray(raw.toolsAtClient) ? raw.toolsAtClient : [],
      orders: Array.isArray(raw.orders) ? raw.orders : [],
      openDocs: {
        total: num(raw.openDocs?.total),
        hidden: num(raw.openDocs?.hidden),
        rows: Array.isArray(raw.openDocs?.rows) ? raw.openDocs.rows : [],
      },
    } as BriefValues;
  }, [data]);

  const hasLoaded = Array.isArray(data)
    ? data.some((item: { reportType?: string }) => item?.reportType === 'DailyBrief')
    : false;

  const moneyLines = useMemo(() => {
    const money = values.money;
    const income =
      money.incomeFromClients + money.incomeFromDepartments;
    const out =
      money.outForZP +
      money.outForCharges +
      money.outForSuppliers +
      money.outForDepartments +
      money.outForFounders;
    const lines: Array<{ label: string; value: number; strong?: boolean; keep?: boolean }> = [
      { label: t('Давр бошига колдик пуллар'), value: money.startBalance, strong: true, keep: true },
      { label: t('Корхонага кирган пул (мижозлардан)'), value: money.incomeFromClients },
      { label: t('Корхонага кирган пул (ички корхоналардан)'), value: money.incomeFromDepartments },
      { label: t('Жами кирим'), value: income, strong: true },
      { label: t('Ходимларга ойлик берилди'), value: money.outForZP },
      { label: t('Корхона учун харажат килинди'), value: money.outForCharges },
      { label: t('Таъминотчиларга берилди'), value: money.outForSuppliers },
      { label: t('Ички корхоналарга берилди'), value: money.outForDepartments },
      { label: t('Таъсисчига берилди'), value: money.outForFounders },
      { label: t('Жами чиқим'), value: out, strong: true },
      { label: t('Давр охирига колдик пул'), value: money.endBalance, strong: true, keep: true },
      { label: t('Ҳисоб: боши + кирим − чиқим'), value: money.expectedEndBalance, strong: true, keep: true },
      { label: t('Фарқ'), value: money.checkDiff, keep: true },
    ];
    return lines.filter((line) => line.keep || numberValue(line.value) !== '0');
  }, [values.money]);

  const header = values.header;

  return (
    <div className={`${styles.container} ${className || ''}`} {...props}>
      <div className={styles.title}>
        {t('Кунлик хисобот')}
        {enterpriseName ? ` — ${enterpriseName}` : ''}
      </div>
      <div className={styles.subtitle}>
        {t('Қолдиқлар — давр охирига, пул ҳаракати — танланган давр')}
        {values.asOf ? ` · ${formatDate(values.asOf)}` : ''}
      </div>

      {!hasLoaded ? (
        <div className={styles.empty}>{t('Маълумот юкланмади')}</div>
      ) : (
        <>
          <div className={styles.cards}>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Касса')}</div>
              <div className={styles.cardValue}>{numberValue(header.cash)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Банк')}</div>
              <div className={styles.cardValue}>{numberValue(header.bank)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Дебиторлар')}</div>
              <div className={styles.cardValue}>{numberValue(header.debtors)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Кредиторлар')}</div>
              <div className={styles.cardValue}>{numberValue(header.creditors)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Ижара қўлда')}</div>
              <div className={styles.cardValue}>{numberValue(header.rentOnHand)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Ундириш')}</div>
              <div className={styles.cardValue}>{numberValue(header.toDemand)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Ускуна омборда')}</div>
              <div className={styles.cardValue}>{numberValue(header.toolsWarehouseQty)}</div>
              <div className={styles.cardHint}>{numberValue(header.toolsWarehouseSum)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Ускуна мижозда')}</div>
              <div className={styles.cardValue}>{numberValue(header.toolsAtClientQty)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Буюртмалар')}</div>
              <div className={styles.cardValue}>{header.ordersCount}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.cardLabel}>{t('Ҳужжатлар')}</div>
              <div className={styles.cardValue}>{header.openDocsCount}</div>
            </div>
          </div>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Пул ҳаракати')}</h3>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <tbody>
                  {moneyLines.map((line) => (
                    <tr key={line.label}>
                      <td className={line.strong ? styles.strong : undefined}>{line.label}</td>
                      <td className={`${styles.amountCol} ${line.strong ? styles.strong : ''}`}>
                        {numberValue(line.value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Кунлик прокат')}</h3>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <tbody>
                  <tr>
                    <td>{t('Берилди')}</td>
                    <td className={styles.amountCol}>
                      {numberValue(values.rentalOps.issuedQty)} · {values.rentalOps.issuedDocs}
                    </td>
                  </tr>
                  <tr>
                    <td>{t('Қайтарилди')}</td>
                    <td className={styles.amountCol}>
                      {numberValue(values.rentalOps.returnedQty)} · {values.rentalOps.returnedDocs}
                    </td>
                  </tr>
                  <tr>
                    <td>{t('Ўтказилган ижара')}</td>
                    <td className={styles.amountCol}>{numberValue(values.rentalOps.rentalIncome)}</td>
                  </tr>
                  <tr>
                    <td>{t('Сотув')}</td>
                    <td className={styles.amountCol}>{numberValue(values.rentalOps.salesIncome)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Пул қолдиқлари')}</h3>
            {values.cashDesks.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.nameCol}>{t('Номи')}</th>
                      <th>{t('Тури')}</th>
                      <th className={styles.amountCol}>{t('Сумма')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {values.cashDesks.map((row) => (
                      <tr key={`${row.kind}-${row.id}`}>
                        <td>{row.name}</td>
                        <td>{t(CASH_KIND_LABELS[row.kind] || row.kind)}</td>
                        <td className={styles.amountCol}>{numberValue(num(row.amount))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={styles.footer}>
                      <td>{t('Жами')}</td>
                      <td />
                      <td className={styles.amountCol}>
                        {numberValue(
                          values.cashDesks.reduce((sum, row) => sum + num(row.amount), 0),
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          <PartyTable
            title={t('Дебиторлар')}
            rows={values.clients}
            showRental
          />
          <PartyTable title={t('Кредиторлар')} rows={values.suppliers} />

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Ходимлар')}</h3>
            <div className={styles.sectionNote}>
              {t('Биз қарз — ойлик, у қарз — ҳисобдор пул')}
            </div>
            {values.workers.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.numCol}>№</th>
                      <th className={styles.nameCol}>{t('Номи')}</th>
                      <th className={styles.amountCol}>{t('Биз қарз')}</th>
                      <th className={styles.amountCol}>{t('У қарз')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {values.workers.map((row, index) => (
                      <tr key={`${row.id}-${index}`}>
                        <td className={styles.numCol}>{index + 1}</td>
                        <td>{row.name}</td>
                        <td className={styles.amountCol}>{numberValue(num(row.salaryOwed))}</td>
                        <td className={styles.amountCol}>{numberValue(num(row.accountable))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={styles.footer}>
                      <td />
                      <td>{t('Жами')}</td>
                      <td className={styles.amountCol}>
                        {numberValue(
                          values.workers.reduce((sum, row) => sum + num(row.salaryOwed), 0),
                        )}
                      </td>
                      <td className={styles.amountCol}>
                        {numberValue(
                          values.workers.reduce((sum, row) => sum + num(row.accountable), 0),
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Омбор')}</h3>
            {values.warehouseName ? (
              <div className={styles.sectionNote}>{values.warehouseName}</div>
            ) : null}
            {values.warehouseGroups.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              values.warehouseGroups.map((group) => (
                <div key={group.schet}>
                  <div className={styles.groupTitle}>
                    {t(SCHET_LABELS[group.schet] || group.schet)}
                    {' · '}
                    {numberValue(num(group.qty))}
                    {' · '}
                    {numberValue(num(group.sum))}
                  </div>
                  <SimpleTable
                    columns={[t('Номи'), t('Сони'), t('Сумма')]}
                    rows={(group.rows || []).map((row: WarehouseRow, index) => [
                      `${index + 1}. ${row.name}`,
                      numberValue(num(row.qty)),
                      numberValue(num(row.sum)),
                    ])}
                  />
                </div>
              ))
            )}
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Ускуналар мижозда')}</h3>
            <div className={styles.sectionNote}>
              {t('Очиқ узатишлар. Ижара — агар ҳозир қайтарилса')}
            </div>
            {values.toolsAtClient.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.nameCol}>{t('Мижоз')}</th>
                      <th className={styles.nameCol}>{t('Ускуна')}</th>
                      <th className={styles.amountCol}>{t('Сони')}</th>
                      <th>{t('Накладной')}</th>
                      <th>{t('Сана')}</th>
                      <th className={styles.amountCol}>{t('Муддат')}</th>
                      <th className={styles.amountCol}>{t('Тариф')}</th>
                      <th className={styles.amountCol}>{t('Ижара')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {values.toolsAtClient.map((row, index) => (
                      <tr key={`${row.transferDocId}-${row.toolId}-${index}`}>
                        <td>{row.clientName}</td>
                        <td>
                          {row.toolName}
                          {row.isSublease ? ` · ${t('суб')} ${row.partnerName || ''}` : ''}
                        </td>
                        <td className={styles.amountCol}>{numberValue(num(row.openQty))}</td>
                        <td className={styles.amountCol}>
                          {row.transferDocId ? String(row.transferDocId) : '—'}
                        </td>
                        <td>{formatDate(num(row.settlementDate))}</td>
                        <td className={styles.amountCol}>
                          {numberValue(num(row.billedUnits || row.daysOut))}{' '}
                          {t(RENT_BASIS_LABELS[row.rentBasis] || '')}
                        </td>
                        <td className={styles.amountCol}>{numberValue(num(row.tariff))}</td>
                        <td className={styles.amountCol}>{numberValue(num(row.rentSum))}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={styles.footer}>
                      <td>{t('Жами')}</td>
                      <td />
                      <td className={styles.amountCol}>
                        {numberValue(
                          values.toolsAtClient.reduce((sum, row) => sum + num(row.openQty), 0),
                        )}
                      </td>
                      <td />
                      <td />
                      <td />
                      <td />
                      <td className={styles.amountCol}>
                        {numberValue(
                          values.toolsAtClient.reduce((sum, row) => sum + num(row.rentSum), 0),
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Бажарилмаган буюртмалар')}</h3>
            {values.orders.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th className={styles.numCol}>№</th>
                      <th className={styles.nameCol}>{t('Мижоз')}</th>
                      <th>{t('Кун')}</th>
                      <th>{t('Ҳолат')}</th>
                      <th className={styles.amountCol}>{t('Сони')}</th>
                      <th className={styles.nameCol}>{t('Омбор')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {values.orders.map((row, index) => (
                      <tr key={`${row.id}-${index}`}>
                        <td className={styles.numCol}>{row.id}</td>
                        <td>{row.clientName}</td>
                        <td className={styles.amountCol}>{num(row.daysWaiting)}</td>
                        <td>
                          <span className={`${styles.badge} ${orderStatusClass(row.status)}`}>
                            {orderStatusLabel(row.status)}
                          </span>
                        </td>
                        <td className={styles.amountCol}>{numberValue(num(row.qtyTotal))}</td>
                        <td>{row.warehouseName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>{t('Ёпилмаган ҳужжатлар')}</h3>
            <div className={styles.sectionNote}>
              {t('Кутилмоқда — ҳаммаси, қоралама — фақат ускуна узатиш ва олиш')}
            </div>
            {values.openDocs.rows.length === 0 ? (
              <div className={styles.empty}>{t('Маълумот топилмади')}</div>
            ) : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th className={styles.numCol}>№</th>
                        <th>{t('Сана')}</th>
                        <th className={styles.nameCol}>{t('Тури')}</th>
                        <th>{t('Ҳолат')}</th>
                        <th className={styles.nameCol}>{t('Хамкор')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {values.openDocs.rows.map((row) => (
                        <tr key={row.id}>
                          <td className={styles.numCol}>{row.id}</td>
                          <td>{formatDate(num(row.date))}</td>
                          <td>{t(DOC_LABELS[row.documentType] || row.documentType)}</td>
                          <td>
                            <span
                              className={`${styles.badge} ${
                                row.status === 'PENDING' ? styles.badgeWait : styles.badgeDraft
                              }`}
                            >
                              {docStatusLabel(row.status)}
                            </span>
                          </td>
                          <td>{row.partyName || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {values.openDocs.hidden > 0 ? (
                  <div className={styles.sectionNote}>
                    {t('Яна {{v0}} та', { v0: values.openDocs.hidden })}
                  </div>
                ) : null}
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
};

const PartyTable = ({
  title,
  rows,
  showRental = false,
}: {
  title: string;
  rows: PartyRow[];
  showRental?: boolean;
}) => {
  const totals = rows.reduce(
    (acc, row) => {
      acc.debit += row.debit;
      acc.credit += row.credit;
      acc.rentOnHand += row.rentOnHand;
      acc.toDemand += row.toDemand;
      return acc;
    },
    { debit: 0, credit: 0, rentOnHand: 0, toDemand: 0 },
  );
  const showPartnerCost = !showRental && rows.some((row) => row.rentOnHand > 0);

  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {rows.length === 0 ? (
        <div className={styles.empty}>{t('Маълумот топилмади')}</div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.numCol}>№</th>
                <th className={styles.nameCol}>{t('Номи')}</th>
                <th className={styles.amountCol}>{t('Дебет')}</th>
                <th className={styles.amountCol}>{t('Кредит')}</th>
                {showRental ? <th className={styles.amountCol}>{t('Ижара')}</th> : null}
                {showRental ? <th className={styles.amountCol}>{t('Ундириш')}</th> : null}
                {showPartnerCost ? <th className={styles.amountCol}>{t('Ҳамкор улуши')}</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row.id}-${index}`}>
                  <td className={styles.numCol}>{index + 1}</td>
                  <td>{row.name}</td>
                  <td className={styles.amountCol}>{numberValue(row.debit)}</td>
                  <td className={styles.amountCol}>{numberValue(row.credit)}</td>
                  {showRental ? (
                    <td className={styles.amountCol}>{numberValue(row.rentOnHand)}</td>
                  ) : null}
                  {showRental ? (
                    <td className={styles.amountCol}>{numberValue(row.toDemand)}</td>
                  ) : null}
                  {showPartnerCost ? (
                    <td className={styles.amountCol}>
                      {row.rentOnHand > 0 ? numberValue(row.rentOnHand) : ''}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className={styles.footer}>
                <td />
                <td>{t('Жами')}</td>
                <td className={styles.amountCol}>{numberValue(totals.debit)}</td>
                <td className={styles.amountCol}>{numberValue(totals.credit)}</td>
                {showRental ? (
                  <td className={styles.amountCol}>{numberValue(totals.rentOnHand)}</td>
                ) : null}
                {showRental ? (
                  <td className={styles.amountCol}>{numberValue(totals.toDemand)}</td>
                ) : null}
                {showPartnerCost ? (
                  <td className={styles.amountCol}>{numberValue(totals.rentOnHand)}</td>
                ) : null}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
};

const SimpleTable = ({
  columns,
  rows,
}: {
  columns: string[];
  rows: string[][];
}) => (
  <div className={styles.tableWrap}>
    <table className={styles.table}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column} className={column === columns[0] ? styles.nameCol : undefined}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>
            {row.map((cell, cellIndex) => (
              <td
                key={cellIndex}
                className={cellIndex === 0 ? styles.nameCol : styles.amountCol}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
