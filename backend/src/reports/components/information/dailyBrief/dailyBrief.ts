import { Op } from "sequelize";
import { ClientToolBatchesService } from "src/clientToolBatches/clientToolBatches.service";
import { DocTableItems } from "src/docTableItems/docTableItems.model";
import { DocValues } from "src/docValues/docValues.model";
import { Document } from "src/documents/document.model";
import {
  billableRentDays,
  calcClientToolRent,
  calcPartnerToolRent,
} from "src/documents/helper/clientRentCalc";
import { Entry } from "src/entries/entry.model";
import { DocSTATUS, DocumentType } from "src/interfaces/document.interface";
import { TypeReference, TypeSECTION } from "src/interfaces/reference.interface";
import { Schet, TypeQuery } from "src/interfaces/report.interface";
import { OborotsService } from "src/oborots/oborots.service";
import { ReferencesService } from "src/references/references.service";
import { query } from "src/reports/querys/query";
import { queryKor } from "src/reports/querys/queryKor";
import { Stock } from "src/stocks/stock.model";
import { StocksService } from "src/stocks/stocks.service";
import { SubleaseToolBatchesService } from "src/subleaseToolBatches/subleaseToolBatches.service";
import { clientDebitCredit } from "../clientDebitCredit/clientDebitCredit";
import { rentalUnfulfilledOrders } from "../rentalUnfulfilledOrders/rentalUnfulfilledOrders";
import { tmzMainWarehouseBalance } from "../tmzMainWarehouseBalance/tmzMainWarehouseBalance";
import { toolsCurrentBalance } from "../toolsCurrentBalance/toolsCurrentBalance";

const QTY_EPS = 0.0001;
const OPEN_DOCS_LIMIT = 30;
const WAREHOUSE_SCHETS = ["S10", "S28", "S21", "S29", "S11"] as const;
const MIN_RENT_HOURS = 24;

const TOOL_DRAFT_TYPES = [
  DocumentType.TransferToolsToClient,
  DocumentType.ReceiveToolsFromClient,
  DocumentType.TransferSubleaseToolsToClient,
  DocumentType.ReceiveSubleaseToolsFromClient,
];

const ISSUE_TYPES = [
  DocumentType.TransferToolsToClient,
  DocumentType.TransferSubleaseToolsToClient,
];

const RETURN_TYPES = [
  DocumentType.ReceiveToolsFromClient,
  DocumentType.ReceiveSubleaseToolsFromClient,
];

const SALE_TYPES = [
  DocumentType.SaleTools,
  DocumentType.SaleTovar,
  DocumentType.SaleProd,
  DocumentType.SaleMaterial,
  DocumentType.SaleHalfStuff,
  DocumentType.SaleOS,
  DocumentType.FurnitureOrderSale,
];

export type PartyRow = {
  id: number;
  name: string;
  debit: number;
  credit: number;
  hasOpenRental: boolean;
  openRentalQty: number;
  rentOnHand: number;
  toDemand: number;
};

export type CashDeskKind = "CASH" | "PLASTIK" | "BANK" | "OTHER";

export type DailyBriefCashDesk = {
  id: number;
  name: string;
  kind: CashDeskKind;
  amount: number;
};

export type DailyBriefWorker = {
  id: number;
  name: string;
  salaryOwed: number;
  accountable: number;
};

export type DailyBriefMoney = {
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

export type DailyBriefWarehouseRow = {
  id: number;
  name: string;
  qty: number;
  sum: number;
};

export type DailyBriefWarehouseGroup = {
  schet: string;
  qty: number;
  sum: number;
  rows: DailyBriefWarehouseRow[];
};

export type DailyBriefRentBasis = "legacy" | "hour" | "day";

export type DailyBriefToolAtClient = {
  clientId: number;
  clientName: string;
  toolId: number;
  toolName: string;
  openQty: number;
  transferDocId: number;
  settlementDate: number;
  daysOut: number;
  billedUnits: number;
  rentBasis: DailyBriefRentBasis;
  hourlyTariff: number;
  dailyTariff: number;
  tariff: number;
  rentSum: number;
  partnerCostSum: number;
  isSublease: boolean;
  partnerId: number;
  partnerName: string;
};

export type DailyBriefOrder = {
  id: number;
  clientName: string;
  daysWaiting: number;
  status: string;
  qtyTotal: number;
  warehouseName: string;
};

export type DailyBriefOpenDoc = {
  id: number;
  date: number;
  documentType: string;
  status: string;
  partyName: string;
};

export type DailyBriefRentalOps = {
  issuedQty: number;
  issuedDocs: number;
  returnedQty: number;
  returnedDocs: number;
  rentalIncome: number;
  salesIncome: number;
};

export type DailyBriefValues = {
  asOf: number;
  header: {
    cash: number;
    bank: number;
    debtors: number;
    creditors: number;
    rentOnHand: number;
    toDemand: number;
    toolsWarehouseQty: number;
    toolsWarehouseSum: number;
    toolsAtClientQty: number;
    ordersCount: number;
    openDocsCount: number;
  };
  money: DailyBriefMoney;
  cashDesks: DailyBriefCashDesk[];
  rentalOps: DailyBriefRentalOps;
  clients: PartyRow[];
  suppliers: PartyRow[];
  workers: DailyBriefWorker[];
  warehouseName: string;
  warehouseGroups: DailyBriefWarehouseGroup[];
  toolsAtClient: DailyBriefToolAtClient[];
  orders: DailyBriefOrder[];
  openDocs: {
    total: number;
    hidden: number;
    rows: DailyBriefOpenDoc[];
  };
};

const namesById = (data: any): Map<number, string> => {
  const map = new Map<number, string>();
  if (!Array.isArray(data)) return map;
  for (const item of data) {
    const id = Number(item?.id);
    if (!Number.isFinite(id) || id <= 0 || !item?.name) continue;
    map.set(id, String(item.name));
  }
  return map;
};

const nameOf = (names: Map<number, string>, id: number): string =>
  names.get(id) || (id > 0 ? `#${id}` : "—");

const shownMoney = (value: number): number => Math.round(value * 10) / 10;

const round2 = (n: number) => Math.round(n * 100) / 100;

const closingAsOf = (endDate: number | null): number | null =>
  endDate != null && Number(endDate) > 0 ? Number(endDate) + 1 : endDate;

export const billedRentUnits = (
  basis: DailyBriefRentBasis,
  rentHours: number,
  settlementDate: number,
  asOf: number,
): number => {
  if (basis === "day") return billableRentDays(settlementDate, asOf);
  if (basis === "hour") return Math.round(rentHours);
  return rentHours;
};

const cashDeskKind = (section: unknown): CashDeskKind => {
  if (section === TypeSECTION.CASH) return "CASH";
  if (section === TypeSECTION.PLASTIK) return "PLASTIK";
  if (section === TypeSECTION.BANK) return "BANK";
  return "OTHER";
};

const CASH_KIND_RANK: Record<CashDeskKind, number> = {
  CASH: 0,
  PLASTIK: 1,
  BANK: 2,
  OTHER: 3,
};

const amountOnSchet = async (
  schet: Schet,
  typeQuery: TypeQuery.KOSUM | TypeQuery.POSUM,
  subcontoId: number,
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<number> => {
  const value = Number(
    await query(
      schet,
      typeQuery,
      startDate,
      endDate,
      subcontoId,
      null,
      null,
      stocksService,
      oborotsService,
      enterpriseId,
    ),
  );
  return Number.isFinite(value) ? value : 0;
};

const cashAndBank = async (
  data: any[],
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<{
  cash: number;
  bank: number;
  startBalance: number;
  endBalance: number;
  desks: DailyBriefCashDesk[];
}> => {
  const storages = data.filter((item) => {
    if (item?.typeReference !== TypeReference.STORAGES) return false;
    if (enterpriseId !== null && enterpriseId !== undefined) {
      return item.enterpriseId === enterpriseId || item.enterpriseId === null;
    }
    return true;
  });
  const endQueryDate = closingAsOf(endDate);

  const rows = await Promise.all(
    storages.map(async (item) => {
      const [cashStart, cashEnd, bankStart, bankEnd] = await Promise.all([
        amountOnSchet(
          Schet.S50,
          TypeQuery.POSUM,
          item.id,
          startDate,
          endDate,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
        amountOnSchet(
          Schet.S50,
          TypeQuery.KOSUM,
          item.id,
          startDate,
          endQueryDate,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
        item.refValues?.typeSection === TypeSECTION.BANK
          ? amountOnSchet(
              Schet.S51,
              TypeQuery.POSUM,
              item.id,
              startDate,
              endDate,
              stocksService,
              oborotsService,
              enterpriseId,
            )
          : Promise.resolve(0),
        item.refValues?.typeSection === TypeSECTION.BANK
          ? amountOnSchet(
              Schet.S51,
              TypeQuery.KOSUM,
              item.id,
              startDate,
              endQueryDate,
              stocksService,
              oborotsService,
              enterpriseId,
            )
          : Promise.resolve(0),
      ]);
      return {
        id: Number(item.id) || 0,
        name: item?.name ? String(item.name) : `#${item.id}`,
        kind: cashDeskKind(item.refValues?.typeSection),
        amount: cashEnd + bankEnd,
        startAmount: cashStart + bankStart,
      };
    }),
  );

  const desks = rows
    .filter((row) => shownMoney(row.amount) !== 0)
    .map(({ id, name, kind, amount }) => ({ id, name, kind, amount }))
    .sort(
      (a, b) =>
        CASH_KIND_RANK[a.kind] - CASH_KIND_RANK[b.kind] ||
        a.name.localeCompare(b.name, "ru"),
    );

  return rows.reduce(
    (acc, row) => {
      if (row.kind === "BANK") acc.bank += row.amount;
      else acc.cash += row.amount;
      acc.startBalance += row.startAmount;
      acc.endBalance += row.amount;
      return acc;
    },
    { cash: 0, bank: 0, startBalance: 0, endBalance: 0, desks },
  );
};

const korIncome = async (
  cashSchet: Schet,
  corrSchet: Schet,
  startDate: number | null,
  endDate: number | null,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<number> => {
  const value = Number(
    await queryKor(
      cashSchet,
      corrSchet,
      TypeQuery.ODS,
      startDate,
      endDate,
      null,
      null,
      null,
      oborotsService,
      enterpriseId,
    ),
  );
  return Number.isFinite(value) ? value : 0;
};

const korOut = async (
  debetSchet: Schet,
  cashSchet: Schet,
  startDate: number | null,
  endDate: number | null,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<number> => {
  const value = Number(
    await queryKor(
      debetSchet,
      cashSchet,
      TypeQuery.OKS,
      startDate,
      endDate,
      null,
      null,
      null,
      oborotsService,
      enterpriseId,
    ),
  );
  return Number.isFinite(value) ? value : 0;
};

const moneyFlow = async (
  startDate: number | null,
  endDate: number | null,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<
  Omit<DailyBriefMoney, "startBalance" | "endBalance" | "expectedEndBalance" | "checkDiff">
> => {
  const pairIncome = async (corr: Schet) =>
    (await korIncome(Schet.S50, corr, startDate, endDate, oborotsService, enterpriseId)) +
    (await korIncome(Schet.S51, corr, startDate, endDate, oborotsService, enterpriseId));
  const pairOut = async (debet: Schet) =>
    (await korOut(debet, Schet.S50, startDate, endDate, oborotsService, enterpriseId)) +
    (await korOut(debet, Schet.S51, startDate, endDate, oborotsService, enterpriseId));

  const [
    incomeFromClients,
    incomeFromDepartments,
    outForZP,
    outForCharges,
    outForSuppliers,
    outForDepartments,
    outForFounders,
  ] = await Promise.all([
    pairIncome(Schet.S40),
    pairIncome(Schet.S41),
    pairOut(Schet.S67),
    pairOut(Schet.S20),
    pairOut(Schet.S60),
    pairOut(Schet.S41),
    pairOut(Schet.S66),
  ]);

  return {
    incomeFromClients,
    incomeFromDepartments,
    outForZP,
    outForCharges,
    outForSuppliers,
    outForDepartments,
    outForFounders,
  };
};

const workerBalances = async (
  data: any[],
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<DailyBriefWorker[]> => {
  const workers = data.filter((item) => {
    if (item?.typeReference !== TypeReference.WORKERS) return false;
    if (enterpriseId !== null && enterpriseId !== undefined) {
      return item.enterpriseId === enterpriseId || item.enterpriseId === null;
    }
    return true;
  });
  const endQueryDate = closingAsOf(endDate);

  const rows = await Promise.all(
    workers.map(async (item) => {
      const [salary, accountable] = await Promise.all([
        amountOnSchet(
          Schet.S67,
          TypeQuery.KOSUM,
          item.id,
          startDate,
          endQueryDate,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
        amountOnSchet(
          Schet.S71,
          TypeQuery.KOSUM,
          item.id,
          startDate,
          endQueryDate,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
      ]);
      return {
        id: Number(item.id) || 0,
        name: item?.name ? String(item.name) : `#${item.id}`,
        salaryOwed: -salary,
        accountable,
      };
    }),
  );

  return rows
    .filter(
      (row) =>
        shownMoney(row.salaryOwed) !== 0 || shownMoney(row.accountable) !== 0,
    )
    .sort((a, b) => {
      const weight = (row: DailyBriefWorker) =>
        Math.max(Math.abs(row.salaryOwed), Math.abs(row.accountable));
      return weight(b) - weight(a) || a.name.localeCompare(b.name, "ru");
    });
};

const loadWarehouseBalances = async (
  warehouseId: number | null,
  asOf: number,
  enterpriseId: number | null,
): Promise<Record<string, { qty: number; sum: number; schet: string }>> => {
  if (!warehouseId) return {};
  const stockWhere: Record<string, unknown> = {
    schet: { [Op.in]: [...WAREHOUSE_SCHETS] },
    firstSubcontoId: warehouseId,
    secondSubcontoId: { [Op.ne]: null },
    date: { [Op.lt]: asOf + 1 },
  };
  if (enterpriseId != null) stockWhere.enterpriseId = enterpriseId;

  const stockRows = await Stock.findAll({
    where: stockWhere,
    attributes: [
      "schet",
      "secondSubcontoId",
      "remainCount",
      "remainTotal",
      "date",
      "id",
    ],
    order: [
      ["schet", "ASC"],
      ["secondSubcontoId", "ASC"],
      ["date", "DESC"],
      ["id", "DESC"],
    ],
  });

  const latest = new Map<string, { qty: number; sum: number; schet: string }>();
  for (const stock of stockRows) {
    const tmzId = Number(stock.secondSubcontoId);
    if (!tmzId) continue;
    const schet = String(stock.schet || "");
    const key = `${schet}:${tmzId}`;
    if (latest.has(key)) continue;
    latest.set(key, {
      qty: Number(stock.remainCount) || 0,
      sum: Number(stock.remainTotal) || 0,
      schet,
    });
  }
  return Object.fromEntries(latest.entries());
};

const warehouseGroups = (
  balances: Record<string, { qty: number; sum: number; schet: string }>,
  names: Map<number, string>,
): DailyBriefWarehouseGroup[] => {
  const grouped = new Map<string, DailyBriefWarehouseRow[]>();
  for (const schet of WAREHOUSE_SCHETS) grouped.set(schet, []);

  for (const [rawKey, entry] of Object.entries(balances || {})) {
    const schet = String(entry?.schet || "");
    if (!grouped.has(schet)) continue;
    const qty = Number(entry?.qty) || 0;
    const sum = Number(entry?.sum) || 0;
    if (Math.abs(qty) < QTY_EPS && shownMoney(sum) === 0) continue;
    const id = Number(String(rawKey).split(":")[1] || rawKey);
    grouped.get(schet)!.push({
      id,
      name: nameOf(names, id),
      qty,
      sum,
    });
  }

  const groups: DailyBriefWarehouseGroup[] = [];
  for (const schet of WAREHOUSE_SCHETS) {
    const rows = grouped.get(schet) || [];
    if (!rows.length) continue;
    rows.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    groups.push({
      schet,
      qty: rows.reduce((sum, row) => sum + row.qty, 0),
      sum: rows.reduce((sum, row) => sum + row.sum, 0),
      rows,
    });
  }
  return groups;
};

const loadOpenDocs = async (
  enterpriseId: number,
  names: Map<number, string>,
): Promise<DailyBriefValues["openDocs"]> => {
  const where = {
    enterpriseId,
    [Op.or]: [
      { docStatus: DocSTATUS.PENDING },
      {
        docStatus: DocSTATUS.OPEN,
        documentType: { [Op.in]: TOOL_DRAFT_TYPES },
      },
    ],
  };

  const total = await Document.count({ where });
  const docs = await Document.findAll({
    where,
    include: [DocValues],
    order: [
      ["date", "ASC"],
      ["id", "ASC"],
    ],
    limit: OPEN_DOCS_LIMIT,
  });

  const rows: DailyBriefOpenDoc[] = docs.map((doc) => {
    const values = doc.docValues;
    const partyId =
      Number(values?.receiverId) ||
      Number(values?.partnerId) ||
      Number(values?.senderId) ||
      0;
    return {
      id: Number(doc.id),
      date: Number(doc.date) || 0,
      documentType: String(doc.documentType || ""),
      status: String(doc.docStatus || ""),
      partyName: partyId > 0 ? nameOf(names, partyId) : "—",
    };
  });

  return {
    total,
    hidden: Math.max(0, total - rows.length),
    rows,
  };
};

const ownToolRow = (
  batch: {
    clientId: number;
    toolId: number;
    openQty: number;
    transferDocId: number;
    settlementDate: number;
    hourlyTariff?: number;
    dailyTariff?: number;
    tariffIsDaily?: boolean;
    toolCategory?: string | null;
  },
  asOf: number,
  names: Map<number, string>,
): DailyBriefToolAtClient | null => {
  const openQty = Number(batch.openQty) || 0;
  const settlementDate = Number(batch.settlementDate) || 0;
  if (openQty <= QTY_EPS) return null;
  if (!Number.isFinite(settlementDate) || settlementDate <= 0 || settlementDate > asOf) {
    return null;
  }
  const hourlyTariff = Number(batch.hourlyTariff) || 0;
  const dailyTariff = Number(batch.dailyTariff) || 0;
  const rawHours = Math.max(0, (asOf - settlementDate) / 3_600_000);
  const rent = calcClientToolRent({
    rawHours,
    count: openQty,
    hourlyTariff,
    dailyTariff,
    toolCategory: batch.toolCategory,
    tariffIsDaily: batch.tariffIsDaily === true,
    settlementDate,
    returnDateTime: asOf,
  });
  const clientId = Number(batch.clientId) || 0;
  const toolId = Number(batch.toolId) || 0;
  return {
    clientId,
    clientName: nameOf(names, clientId),
    toolId,
    toolName: nameOf(names, toolId),
    openQty,
    transferDocId: Number(batch.transferDocId) || 0,
    settlementDate,
    daysOut: billedRentUnits(rent.basis, rent.rentHours, settlementDate, asOf),
    billedUnits: billedRentUnits(rent.basis, rent.rentHours, settlementDate, asOf),
    rentBasis: rent.basis,
    hourlyTariff,
    dailyTariff,
    tariff: rent.basis === "day" ? dailyTariff : hourlyTariff,
    rentSum: rent.rentSum,
    partnerCostSum: 0,
    isSublease: false,
    partnerId: 0,
    partnerName: "",
  };
};

const subleaseToolRow = (
  batch: {
    clientId: number;
    partnerId: number;
    toolId: number;
    openQty: number;
    transferDocId: number;
    settlementDate: number;
    hourlyTariff?: number;
    partnerHourlyTariff?: number;
    dailyTariff?: number;
    tariffIsDaily?: boolean;
    toolCategory?: string | null;
  },
  asOf: number,
  names: Map<number, string>,
): DailyBriefToolAtClient | null => {
  const openQty = Number(batch.openQty) || 0;
  const settlementDate = Number(batch.settlementDate) || 0;
  if (openQty <= QTY_EPS) return null;
  if (!Number.isFinite(settlementDate) || settlementDate <= 0 || settlementDate > asOf) {
    return null;
  }
  const hourlyTariff = Number(batch.hourlyTariff) || 0;
  const dailyTariff = Number(batch.dailyTariff) || 0;
  const partnerHourlyTariff = Number(batch.partnerHourlyTariff) || 0;
  const rawHours = Math.max(0, (asOf - settlementDate) / 3_600_000);
  const tariffIsDaily = batch.tariffIsDaily === true;
  const clientRent = tariffIsDaily
    ? calcClientToolRent({
        rawHours,
        count: openQty,
        hourlyTariff,
        dailyTariff,
        toolCategory: batch.toolCategory,
        tariffIsDaily: true,
        settlementDate,
        returnDateTime: asOf,
      })
    : null;
  const partnerHours = round2(Math.max(MIN_RENT_HOURS, rawHours));
  const rentHours = clientRent ? clientRent.rentHours : partnerHours;
  const rentBasis: DailyBriefRentBasis = clientRent ? clientRent.basis : "legacy";
  const rentSum = clientRent
    ? clientRent.rentSum
    : round2(partnerHours * hourlyTariff * openQty);
  const partnerCostSum = calcPartnerToolRent({
    rawHours,
    count: openQty,
    partnerHourlyTariff,
    hourlyTariff,
    dailyTariff,
    toolCategory: batch.toolCategory,
    settlementDate,
    returnDateTime: asOf,
  }).rentSum;
  const billedUnits = billedRentUnits(rentBasis, rentHours, settlementDate, asOf);
  const clientId = Number(batch.clientId) || 0;
  const toolId = Number(batch.toolId) || 0;
  const partnerId = Number(batch.partnerId) || 0;
  return {
    clientId,
    clientName: nameOf(names, clientId),
    toolId,
    toolName: nameOf(names, toolId),
    openQty,
    transferDocId: Number(batch.transferDocId) || 0,
    settlementDate,
    daysOut: billedUnits,
    billedUnits,
    rentBasis,
    hourlyTariff,
    dailyTariff,
    tariff: rentBasis === "day" ? dailyTariff : hourlyTariff,
    rentSum,
    partnerCostSum,
    isSublease: true,
    partnerId,
    partnerName: partnerId > 0 ? nameOf(names, partnerId) : "—",
  };
};

const isReturnLine = (tableType: unknown): boolean => {
  const value = String(tableType || "return");
  return value === "return";
};

const isIssueLine = (tableType: unknown): boolean => {
  const value = String(tableType || "");
  return value !== "sale" && value !== "tovar";
};

const loadRentalOps = async (
  enterpriseId: number,
  startDate: number,
  endDate: number,
): Promise<DailyBriefRentalOps> => {
  const docs = await Document.findAll({
    where: {
      enterpriseId,
      docStatus: DocSTATUS.PROVEDEN,
      documentType: { [Op.in]: [...ISSUE_TYPES, ...RETURN_TYPES] },
      date: { [Op.gte]: startDate, [Op.lte]: endDate },
    },
    include: [DocTableItems],
  });

  let issuedQty = 0;
  let issuedDocs = 0;
  let returnedQty = 0;
  let returnedDocs = 0;
  for (const doc of docs) {
    const items = doc.docTableItems || [];
    if (ISSUE_TYPES.includes(doc.documentType as DocumentType)) {
      const qty = items
        .filter((item) => isIssueLine(item.tableType))
        .reduce((sum, item) => sum + (Number(item.count) || 0), 0);
      if (qty > QTY_EPS) {
        issuedDocs += 1;
        issuedQty += qty;
      }
    } else {
      const qty = items
        .filter((item) => isReturnLine(item.tableType))
        .reduce((sum, item) => sum + (Number(item.count) || 0), 0);
      if (qty > QTY_EPS) {
        returnedDocs += 1;
        returnedQty += qty;
      }
    }
  }

  const incomeEntries = await Entry.findAll({
    where: {
      enterpriseId,
      kredit: Schet.S90,
      date: { [Op.gte]: startDate, [Op.lte]: endDate },
    },
    attributes: ["documentType", "total"],
  });

  let rentalIncome = 0;
  let salesIncome = 0;
  for (const entry of incomeEntries) {
    const total = Number(entry.total) || 0;
    const type = String(entry.documentType || "");
    if (RETURN_TYPES.includes(type as DocumentType)) rentalIncome += total;
    else if (SALE_TYPES.includes(type as DocumentType)) salesIncome += total;
  }

  return {
    issuedQty: round2(issuedQty),
    issuedDocs,
    returnedQty: round2(returnedQty),
    returnedDocs,
    rentalIncome: round2(rentalIncome),
    salesIncome: round2(salesIncome),
  };
};

const clientBalance = async (
  clientId: number,
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  enterpriseId?: number | null,
): Promise<{ debit: number; credit: number }> => {
  const valueEnd = Number(
    await query(
      Schet.S40,
      TypeQuery.KOSUM,
      startDate,
      closingAsOf(endDate),
      clientId,
      null,
      null,
      stocksService,
      oborotsService,
      enterpriseId,
    ),
  );
  const balance = Number.isFinite(valueEnd) ? valueEnd : 0;
  return {
    debit: balance > QTY_EPS ? balance : 0,
    credit: balance < -QTY_EPS ? -balance : 0,
  };
};

export const dailyBrief = async (
  data: any,
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  referencesService: ReferencesService | undefined,
  clientToolBatchesService: ClientToolBatchesService | undefined,
  enterpriseId?: number | null,
  subleaseToolBatchesService?: SubleaseToolBatchesService,
): Promise<{ reportType: string; values: DailyBriefValues }> => {
  const asOf = Number(endDate) > 0 ? Number(endDate) : Date.now();
  const names = namesById(data);
  const references = Array.isArray(data) ? data : [];
  const scopedEnterpriseId =
    enterpriseId !== undefined &&
    enterpriseId !== null &&
    Number(enterpriseId) > 0
      ? Number(enterpriseId)
      : null;
  const periodStart = Number(startDate) > 0 ? Number(startDate) : asOf;

  const [
    balances,
    flow,
    staff,
    debitCredit,
    warehouse,
    tools,
    ordersReport,
    openDocs,
    ownBatches,
    subleaseBatches,
    rentalOps,
  ] = await Promise.all([
    cashAndBank(
      references,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
    ),
    moneyFlow(startDate, endDate, oborotsService, enterpriseId),
    workerBalances(
      references,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
    ),
    clientDebitCredit(
      data,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      clientToolBatchesService,
      enterpriseId,
    ),
    tmzMainWarehouseBalance(references, asOf, enterpriseId),
    toolsCurrentBalance(
      references,
      endDate,
      enterpriseId,
      null,
      referencesService,
    ),
    rentalUnfulfilledOrders(data, endDate, stocksService, enterpriseId),
    scopedEnterpriseId
      ? loadOpenDocs(scopedEnterpriseId, names)
      : Promise.resolve({ total: 0, hidden: 0, rows: [] }),
    scopedEnterpriseId && clientToolBatchesService
      ? clientToolBatchesService.findOpenBatches(scopedEnterpriseId)
      : Promise.resolve([]),
    scopedEnterpriseId && subleaseToolBatchesService
      ? subleaseToolBatchesService.findOpenBatches(scopedEnterpriseId)
      : Promise.resolve([]),
    scopedEnterpriseId
      ? loadRentalOps(scopedEnterpriseId, periodStart, asOf)
      : Promise.resolve({
          issuedQty: 0,
          issuedDocs: 0,
          returnedQty: 0,
          returnedDocs: 0,
          rentalIncome: 0,
          salesIncome: 0,
        }),
  ]);

  const toolsAtClient: DailyBriefToolAtClient[] = [
    ...(ownBatches || []).map((batch) => ownToolRow(batch, asOf, names)),
    ...(subleaseBatches || []).map((batch) => subleaseToolRow(batch, asOf, names)),
  ]
    .filter((row): row is DailyBriefToolAtClient => row != null)
    .sort(
      (a, b) =>
        b.rentSum - a.rentSum ||
        a.clientName.localeCompare(b.clientName, "ru") ||
        a.toolName.localeCompare(b.toolName, "ru"),
    );

  const rentByClient = new Map<number, { qty: number; rent: number }>();
  for (const row of toolsAtClient) {
    const prev = rentByClient.get(row.clientId) ?? { qty: 0, rent: 0 };
    prev.qty += row.openQty;
    prev.rent += row.rentSum;
    rentByClient.set(row.clientId, prev);
  }

  const clientMap = new Map<number, PartyRow>();
  for (const row of debitCredit.values?.clients || []) {
    const rent = rentByClient.get(row.id);
    const rentOnHand = round2(rent?.rent || 0);
    const debit = Number(row.debit) || 0;
    const credit = Number(row.credit) || 0;
    clientMap.set(row.id, {
      id: row.id,
      name: row.name,
      debit,
      credit,
      hasOpenRental: (rent?.qty || 0) > QTY_EPS,
      openRentalQty: rent?.qty || Number(row.openRentalQty) || 0,
      rentOnHand,
      toDemand: round2(Math.max(0, debit - credit + rentOnHand)),
    });
  }

  for (const [clientId, rent] of rentByClient.entries()) {
    if (clientMap.has(clientId)) continue;
    const balance = await clientBalance(
      clientId,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
    );
    const rentOnHand = round2(rent.rent);
    clientMap.set(clientId, {
      id: clientId,
      name: nameOf(names, clientId),
      debit: balance.debit,
      credit: balance.credit,
      hasOpenRental: rent.qty > QTY_EPS,
      openRentalQty: rent.qty,
      rentOnHand,
      toDemand: round2(Math.max(0, balance.debit - balance.credit + rentOnHand)),
    });
  }

  const clients = [...clientMap.values()]
    .filter(
      (row) =>
        shownMoney(row.debit) !== 0 ||
        shownMoney(row.credit) !== 0 ||
        shownMoney(row.rentOnHand) !== 0 ||
        row.openRentalQty > QTY_EPS,
    )
    .sort(
      (a, b) =>
        b.toDemand - a.toDemand ||
        b.debit - a.debit ||
        a.name.localeCompare(b.name, "ru"),
    );

  const partnerCostById = new Map<number, number>();
  for (const row of toolsAtClient) {
    if (!row.isSublease || row.partnerId <= 0) continue;
    partnerCostById.set(
      row.partnerId,
      round2((partnerCostById.get(row.partnerId) || 0) + row.partnerCostSum),
    );
  }

  const supplierMap = new Map<number, PartyRow>();
  for (const row of debitCredit.values?.suppliers || []) {
    supplierMap.set(row.id, {
      id: row.id,
      name: row.name,
      debit: Number(row.debit) || 0,
      credit: Number(row.credit) || 0,
      hasOpenRental: false,
      openRentalQty: 0,
      rentOnHand: partnerCostById.get(row.id) || 0,
      toDemand: 0,
    });
  }
  for (const [partnerId, cost] of partnerCostById.entries()) {
    if (supplierMap.has(partnerId) || shownMoney(cost) === 0) continue;
    supplierMap.set(partnerId, {
      id: partnerId,
      name: nameOf(names, partnerId),
      debit: 0,
      credit: 0,
      hasOpenRental: true,
      openRentalQty: 0,
      rentOnHand: cost,
      toDemand: 0,
    });
  }
  const suppliers = [...supplierMap.values()].sort(
    (a, b) =>
      b.credit - a.credit ||
      b.rentOnHand - a.rentOnHand ||
      a.name.localeCompare(b.name, "ru"),
  );

  const orders: DailyBriefOrder[] = (ordersReport.values?.clients || [])
    .flatMap((client) =>
      (client.orders || []).map((order) => ({
        id: order.id,
        clientName: client.clientName,
        daysWaiting: order.daysWaiting,
        status: order.status,
        qtyTotal: order.qtyTotal,
        warehouseName: order.warehouseName,
      })),
    )
    .sort(
      (a, b) =>
        b.daysWaiting - a.daysWaiting ||
        a.clientName.localeCompare(b.clientName, "ru"),
    );

  const toolTotals = tools.values?.totals;
  const warehouseId = Number(warehouse.values?.warehouseId) || null;
  const warehouseBalances = await loadWarehouseBalances(
    warehouseId,
    asOf,
    scopedEnterpriseId,
  );

  const income =
    flow.incomeFromClients + flow.incomeFromDepartments;
  const out =
    flow.outForZP +
    flow.outForCharges +
    flow.outForSuppliers +
    flow.outForDepartments +
    flow.outForFounders;
  const expectedEndBalance = round2(balances.startBalance + income - out);
  const rentOnHand = round2(
    toolsAtClient.reduce((sum, row) => sum + row.rentSum, 0),
  );
  const toDemand = round2(clients.reduce((sum, row) => sum + row.toDemand, 0));
  const toolsAtClientQty = round2(
    toolsAtClient.reduce((sum, row) => sum + row.openQty, 0),
  );

  return {
    reportType: "DailyBrief",
    values: {
      asOf,
      header: {
        cash: balances.cash,
        bank: balances.bank,
        debtors: clients.reduce((sum, row) => sum + row.debit, 0),
        creditors: suppliers.reduce((sum, row) => sum + row.credit, 0),
        rentOnHand,
        toDemand,
        toolsWarehouseQty: Number(toolTotals?.warehouseQty) || 0,
        toolsWarehouseSum: Number(toolTotals?.warehouseSum) || 0,
        toolsAtClientQty,
        ordersCount: Number(ordersReport.values?.summary?.ordersTotal) || 0,
        openDocsCount: openDocs.total,
      },
      money: {
        startBalance: balances.startBalance,
        endBalance: balances.endBalance,
        ...flow,
        expectedEndBalance,
        checkDiff: round2(balances.endBalance - expectedEndBalance),
      },
      cashDesks: balances.desks,
      rentalOps,
      clients,
      suppliers,
      workers: staff,
      warehouseName: warehouse.values?.warehouseName || "",
      warehouseGroups: warehouseGroups(warehouseBalances, names),
      toolsAtClient,
      orders,
      openDocs,
    },
  };
};
