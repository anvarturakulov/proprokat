import { Op } from "sequelize";
import { ClientToolBatchesService } from "src/clientToolBatches/clientToolBatches.service";
import { DocValues } from "src/docValues/docValues.model";
import { Document } from "src/documents/document.model";
import { DocSTATUS, DocumentType } from "src/interfaces/document.interface";
import { TypeReference, TypeSECTION } from "src/interfaces/reference.interface";
import { Schet, TypeQuery } from "src/interfaces/report.interface";
import { OborotsService } from "src/oborots/oborots.service";
import { ReferencesService } from "src/references/references.service";
import { query } from "src/reports/querys/query";
import { StocksService } from "src/stocks/stocks.service";
import { clientDebitCredit } from "../clientDebitCredit/clientDebitCredit";
import { financial } from "../financial/financial";
import { rentalUnfulfilledOrders } from "../rentalUnfulfilledOrders/rentalUnfulfilledOrders";
import { tmzMainWarehouseBalance } from "../tmzMainWarehouseBalance/tmzMainWarehouseBalance";
import { toolsCurrentBalance } from "../toolsCurrentBalance/toolsCurrentBalance";

const DAY_MS = 24 * 60 * 60 * 1000;
const QTY_EPS = 0.0001;
const OPEN_DOCS_LIMIT = 30;
const WAREHOUSE_SCHETS = ["S10", "S28", "S29", "S11"] as const;

const TOOL_DRAFT_TYPES = [
  DocumentType.TransferToolsToClient,
  DocumentType.ReceiveToolsFromClient,
];

type PartyRow = {
  id: number;
  name: string;
  debit: number;
  credit: number;
  hasOpenRental: boolean;
  openRentalQty: number;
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

export type DailyBriefToolAtClient = {
  clientId: number;
  clientName: string;
  toolId: number;
  toolName: string;
  openQty: number;
  transferDocId: number;
  settlementDate: number;
  daysOut: number;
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

export type DailyBriefValues = {
  asOf: number;
  header: {
    cash: number;
    bank: number;
    debtors: number;
    creditors: number;
    toolsWarehouseQty: number;
    toolsWarehouseSum: number;
    toolsAtClientQty: number;
    ordersCount: number;
    openDocsCount: number;
  };
  money: DailyBriefMoney;
  cashDesks: DailyBriefCashDesk[];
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

const financialTotal = (blocks: any, key: string): number => {
  if (!Array.isArray(blocks)) return 0;
  const item = blocks.find((row) => row?.innerReportType === key);
  return Number(item?.total) || 0;
};

const daysBetween = (fromMs: number, toMs: number): number => {
  if (!fromMs || fromMs <= 0) return 0;
  return Math.max(0, Math.floor((toMs - fromMs) / DAY_MS));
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
      TypeQuery.KOSUM,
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
): Promise<{ cash: number; bank: number; desks: DailyBriefCashDesk[] }> => {
  const storages = data.filter((item) => {
    if (item?.typeReference !== TypeReference.STORAGES) return false;
    if (enterpriseId !== null && enterpriseId !== undefined) {
      return item.enterpriseId === enterpriseId || item.enterpriseId === null;
    }
    return true;
  });

  const rows = await Promise.all(
    storages.map(async (item) => {
      const cash = await amountOnSchet(
        Schet.S50,
        item.id,
        startDate,
        endDate,
        stocksService,
        oborotsService,
        enterpriseId,
      );
      const isBank = item.refValues?.typeSection === TypeSECTION.BANK;
      const bank = isBank
        ? await amountOnSchet(
            Schet.S51,
            item.id,
            startDate,
            endDate,
            stocksService,
            oborotsService,
            enterpriseId,
          )
        : 0;
      return {
        id: Number(item.id) || 0,
        name: item?.name ? String(item.name) : `#${item.id}`,
        kind: cashDeskKind(item.refValues?.typeSection),
        amount: cash + bank,
        cash,
        bank,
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
      acc.cash += row.cash;
      acc.bank += row.bank;
      return acc;
    },
    { cash: 0, bank: 0, desks },
  );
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

  const rows = await Promise.all(
    workers.map(async (item) => {
      const [salary, accountable] = await Promise.all([
        amountOnSchet(
          Schet.S67,
          item.id,
          startDate,
          endDate,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
        amountOnSchet(
          Schet.S71,
          item.id,
          startDate,
          endDate,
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

const warehouseGroups = (
  balances: Record<string, { qty: number; sum: number; schet: string }>,
  names: Map<number, string>,
): DailyBriefWarehouseGroup[] => {
  const grouped = new Map<string, DailyBriefWarehouseRow[]>();
  for (const schet of WAREHOUSE_SCHETS) grouped.set(schet, []);

  for (const [rawId, entry] of Object.entries(balances || {})) {
    const schet = String(entry?.schet || "");
    if (!grouped.has(schet)) continue;
    const qty = Number(entry?.qty) || 0;
    const sum = Number(entry?.sum) || 0;
    if (Math.abs(qty) < QTY_EPS && shownMoney(sum) === 0) continue;
    const id = Number(rawId);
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

export const dailyBrief = async (
  data: any,
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  referencesService: ReferencesService | undefined,
  clientToolBatchesService: ClientToolBatchesService | undefined,
  enterpriseId?: number | null,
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

  const [
    moneyBlocks,
    balances,
    staff,
    debitCredit,
    warehouse,
    tools,
    ordersReport,
    openDocs,
    batches,
  ] = await Promise.all([
    financial(data, startDate, endDate, stocksService, oborotsService, enterpriseId),
    cashAndBank(
      references,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
    ),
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
    tmzMainWarehouseBalance(references, endDate, enterpriseId),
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
  ]);

  const clients = [...(debitCredit.values?.clients || [])].sort(
    (a, b) => b.debit - a.debit || a.name.localeCompare(b.name, "ru"),
  );
  const suppliers = [...(debitCredit.values?.suppliers || [])].sort(
    (a, b) => b.credit - a.credit || a.name.localeCompare(b.name, "ru"),
  );

  const toolsAtClient: DailyBriefToolAtClient[] = (batches || [])
    .map((batch) => {
      const openQty = Number(batch.openQty) || 0;
      const clientId = Number(batch.clientId) || 0;
      const toolId = Number(batch.toolId) || 0;
      const settlementDate = Number(batch.settlementDate) || 0;
      return {
        clientId,
        clientName: nameOf(names, clientId),
        toolId,
        toolName: nameOf(names, toolId),
        openQty,
        transferDocId: Number(batch.transferDocId) || 0,
        settlementDate,
        daysOut: daysBetween(settlementDate, asOf),
      };
    })
    .filter((row) => row.openQty > QTY_EPS)
    .sort(
      (a, b) =>
        b.daysOut - a.daysOut ||
        a.clientName.localeCompare(b.clientName, "ru") ||
        a.toolName.localeCompare(b.toolName, "ru"),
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

  return {
    reportType: "DailyBrief",
    values: {
      asOf,
      header: {
        cash: balances.cash,
        bank: balances.bank,
        debtors: clients.reduce((sum, row) => sum + row.debit, 0),
        creditors: suppliers.reduce((sum, row) => sum + row.credit, 0),
        toolsWarehouseQty: Number(toolTotals?.warehouseQty) || 0,
        toolsWarehouseSum: Number(toolTotals?.warehouseSum) || 0,
        toolsAtClientQty: Number(toolTotals?.atClientQty) || 0,
        ordersCount: Number(ordersReport.values?.summary?.ordersTotal) || 0,
        openDocsCount: openDocs.total,
      },
      money: {
        startBalance: financialTotal(moneyBlocks, "startBalans"),
        endBalance: financialTotal(moneyBlocks, "endBalans"),
        incomeFromClients: financialTotal(moneyBlocks, "incomeFromClients"),
        incomeFromDepartments: financialTotal(
          moneyBlocks,
          "incomeFromDepartments",
        ),
        outForZP: financialTotal(moneyBlocks, "outForZP"),
        outForCharges: financialTotal(moneyBlocks, "outForCharges"),
        outForSuppliers: financialTotal(moneyBlocks, "outForSuppliers"),
        outForDepartments: financialTotal(moneyBlocks, "outForDepartments"),
        outForFounders: financialTotal(moneyBlocks, "outForFounders"),
      },
      cashDesks: balances.desks,
      clients,
      suppliers,
      workers: staff,
      warehouseName: warehouse.values?.warehouseName || "",
      warehouseGroups: warehouseGroups(
        warehouse.values?.balances || {},
        names,
      ),
      toolsAtClient,
      orders,
      openDocs,
    },
  };
};
