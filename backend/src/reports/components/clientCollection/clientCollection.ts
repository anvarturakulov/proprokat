import { Op, WhereOptions } from "sequelize";
import { ClientToolBatchesService } from "src/clientToolBatches/clientToolBatches.service";
import { billableRentDays } from "src/documents/helper/clientRentCalc";
import { Document } from "src/documents/document.model";
import { DocValues } from "src/docValues/docValues.model";
import { Entry } from "src/entries/entry.model";
import { TypePartners, TypeReference } from "src/interfaces/reference.interface";
import { Schet } from "src/interfaces/report.interface";
import { Reference } from "src/references/reference.model";
import { ReferencesService } from "src/references/references.service";
import { RefValues } from "src/refvalues/refValues.model";
import { SubleaseToolBatchesService } from "src/subleaseToolBatches/subleaseToolBatches.service";
import { rentalExpectedIncome } from "../rentalExpectedIncome/rentalExpectedIncome";
import { subleaseExpectedIncome } from "../subleaseExpectedIncome/subleaseExpectedIncome";
import { allocatePayments, S40Movement } from "./unpaidDocuments";

/** Как на экране: меньше 0.05 рисуется как 0. */
const SHOWN_EPS = 0.05;
/** Список мог загрузиться раньше, чем раскрыли строку клиента. */
const AS_OF_TOLERANCE_MS = 3_600_000;

const round2 = (n: number) => Math.round(n * 100) / 100;

export type ClientCollectionRow = {
  clientId: number;
  clientName: string;
  phones: string[];
  balance: number;
  rentOnHand: number;
  toDemand: number;
  toolsQty: number;
};

export type ClientCollectionSummary = {
  reportType: "CLIENT_COLLECTION";
  asOf: number;
  clients: ClientCollectionRow[];
};

export type ClientCollectionUnpaidRow = {
  docId: number;
  date: number;
  documentType: string;
  charged: number;
  paid: number;
  remaining: number;
  comment: string;
  debtComment: string;
};

export type ClientCollectionToolRow = {
  toolId: number;
  toolName: string;
  count: number;
  settlementDate: number;
  hourlyTariff: number;
  dailyTariff: number;
  rentBasis: "legacy" | "hour" | "day";
  /** На сколько умножен тариф: дни при rentBasis "day", иначе часы. */
  billedUnits: number;
  rentSum: number;
  transferDocId: number;
  isSublease: boolean;
};

export type ClientCollectionHistoryRow = {
  entryId: number;
  docId: number;
  date: number;
  documentType: string;
  subject: string;
  description: string;
  charge: number;
  payment: number;
  balance: number;
};

export type ClientCollectionDetails = {
  reportType: "CLIENT_COLLECTION_CLIENT";
  asOf: number;
  clientId: number;
  balance: number;
  advance: number;
  rentOnHand: number;
  toDemand: number;
  unpaid: ClientCollectionUnpaidRow[];
  tools: ClientCollectionToolRow[];
  history: ClientCollectionHistoryRow[];
};

export type ClientCollectionDeps = {
  entryModel: typeof Entry;
  documentModel: typeof Document;
  clientToolBatchesService: ClientToolBatchesService;
  subleaseToolBatchesService: SubleaseToolBatchesService;
  referencesService: ReferencesService;
};

type S40Line = S40Movement & {
  entryId: number;
  clientId: number;
  subjectId: number | null;
  description: string;
};

/** Аренда на руках — только прогноз вперёд, прошлая дата заменяется текущей. */
function resolveAsOf(asOf: number): number {
  const now = Date.now();
  return asOf < now - AS_OF_TOLERANCE_MS ? now : asOf;
}

async function loadS40Lines(
  entryModel: typeof Entry,
  enterpriseId: number,
  clientId: number | null,
): Promise<S40Line[]> {
  const byDebit: Record<string, unknown> = { debet: Schet.S40 };
  const byCredit: Record<string, unknown> = { kredit: Schet.S40 };
  if (clientId != null) {
    byDebit.debetFirstSubcontoId = clientId;
    byCredit.kreditFirstSubcontoId = clientId;
  }

  const entries = (await entryModel.findAll({
    where: {
      enterpriseId,
      [Op.or]: [byDebit, byCredit],
    } as WhereOptions,
    attributes: [
      "id",
      "docId",
      "date",
      "documentType",
      "debet",
      "kredit",
      "debetFirstSubcontoId",
      "kreditFirstSubcontoId",
      "kreditSecondSubcontoId",
      "total",
      "description",
    ],
    raw: true,
  })) as unknown as Record<string, any>[];

  const lines: S40Line[] = [];
  for (const entry of entries) {
    const total = Number(entry.total) || 0;
    const base = {
      entryId: Number(entry.id),
      docId: Number(entry.docId),
      date: Number(entry.date),
      documentType: String(entry.documentType),
      description: String(entry.description || ""),
    };
    const push = (rawClientId: unknown, amount: number, subject: unknown) => {
      const id = Number(rawClientId);
      if (!(id > 0) || (clientId != null && id !== clientId)) return;
      lines.push({
        ...base,
        clientId: id,
        amount,
        subjectId: Number(subject) > 0 ? Number(subject) : null,
      });
    };

    if (entry.debet === Schet.S40) {
      push(entry.debetFirstSubcontoId, total, entry.kreditSecondSubcontoId);
    }
    if (entry.kredit === Schet.S40) {
      push(entry.kreditFirstSubcontoId, -total, null);
    }
  }
  return lines;
}

async function loadReferences(ids: number[]): Promise<Map<number, Reference>> {
  if (!ids.length) return new Map();
  const references = await Reference.findAll({
    where: { id: ids },
    include: [{ model: RefValues, required: false }],
  });
  return new Map(references.map((ref) => [Number(ref.id), ref]));
}

/** Повторяет множитель из calcClientToolRent, чтобы срок сходился с суммой. */
function billedUnits(
  tool: {
    rentBasis: ClientCollectionToolRow["rentBasis"];
    rentHours: number;
    settlementDate: number;
  },
  asOf: number,
): number {
  if (tool.rentBasis === "day") {
    return billableRentDays(tool.settlementDate, asOf);
  }
  return tool.rentBasis === "hour"
    ? Math.round(tool.rentHours)
    : tool.rentHours;
}

async function loadToolsOnHand(
  deps: ClientCollectionDeps,
  asOf: number,
  enterpriseId: number,
  clientId: number | null,
): Promise<Map<number, ClientCollectionToolRow[]>> {
  const [own, sublease] = await Promise.all([
    rentalExpectedIncome(
      asOf,
      enterpriseId,
      clientId,
      deps.clientToolBatchesService,
      deps.referencesService,
    ),
    subleaseExpectedIncome(
      asOf,
      enterpriseId,
      clientId,
      deps.subleaseToolBatchesService,
      deps.referencesService,
    ),
  ]);

  const byClient = new Map<number, ClientCollectionToolRow[]>();
  const add = (id: number, row: ClientCollectionToolRow) => {
    const rows = byClient.get(id);
    if (rows) rows.push(row);
    else byClient.set(id, [row]);
  };

  for (const client of own.clients) {
    for (const tool of client.tools) {
      add(client.clientId, {
        toolId: tool.toolId,
        toolName: tool.toolName,
        count: tool.count,
        settlementDate: tool.settlementDate,
        hourlyTariff: tool.hourlyTariff,
        dailyTariff: tool.dailyTariff,
        rentBasis: tool.rentBasis,
        billedUnits: billedUnits(tool, asOf),
        rentSum: tool.rentSum,
        transferDocId: tool.transferDocId,
        isSublease: false,
      });
    }
  }
  for (const client of sublease.clients) {
    for (const tool of client.tools) {
      add(client.clientId, {
        toolId: tool.toolId,
        toolName: tool.toolName,
        count: tool.count,
        settlementDate: tool.settlementDate,
        hourlyTariff: tool.hourlyTariff,
        dailyTariff: tool.dailyTariff,
        rentBasis: tool.rentBasis,
        billedUnits: billedUnits(tool, asOf),
        rentSum: tool.clientRentSum,
        transferDocId: tool.transferDocId,
        isSublease: true,
      });
    }
  }
  return byClient;
}

const sumRent = (tools: ClientCollectionToolRow[]) =>
  round2(tools.reduce((sum, tool) => sum + tool.rentSum, 0));

/** Партнёр другого типа (поставщик, подразделение) — не клиент, как в «Дебитор / кредитор». */
function isClientReference(ref: Reference | undefined): boolean {
  if (!ref) return true;
  return (
    ref.typeReference === TypeReference.PARTNERS &&
    ref.refValues?.typePartners === TypePartners.CLIENTS
  );
}

function phonesOf(ref: Reference | undefined): string[] {
  const values = ref?.refValues;
  if (!values) return [];
  const phones = [values.phoneGlobal, values.phone, values.phone2]
    .map((phone) => String(phone ?? "").trim())
    .filter(Boolean);
  return Array.from(new Set(phones));
}

export async function clientCollectionSummary(
  deps: ClientCollectionDeps,
  requestedAsOf: number,
  enterpriseId: number,
): Promise<ClientCollectionSummary> {
  const asOf = resolveAsOf(requestedAsOf);
  const [lines, toolsByClient] = await Promise.all([
    loadS40Lines(deps.entryModel, enterpriseId, null),
    loadToolsOnHand(deps, asOf, enterpriseId, null),
  ]);

  const balances = new Map<number, number>();
  for (const line of lines) {
    balances.set(line.clientId, (balances.get(line.clientId) ?? 0) + line.amount);
  }

  const ids = Array.from(new Set([...balances.keys(), ...toolsByClient.keys()]));
  const refs = await loadReferences(ids);

  const clients: ClientCollectionRow[] = [];
  for (const id of ids) {
    const tools = toolsByClient.get(id) ?? [];
    const balance = round2(balances.get(id) ?? 0);
    const ref = refs.get(id);
    if (!tools.length && (balance < SHOWN_EPS || !isClientReference(ref))) {
      continue;
    }

    const rentOnHand = sumRent(tools);
    clients.push({
      clientId: id,
      clientName: ref?.name || `ID ${id}`,
      phones: phonesOf(ref),
      balance,
      rentOnHand,
      toDemand: round2(Math.max(0, balance + rentOnHand)),
      toolsQty: round2(tools.reduce((sum, tool) => sum + tool.count, 0)),
    });
  }

  clients.sort(
    (a, b) =>
      b.toDemand - a.toDemand || a.clientName.localeCompare(b.clientName, "ru"),
  );

  return { reportType: "CLIENT_COLLECTION", asOf, clients };
}

export async function clientCollectionDetails(
  deps: ClientCollectionDeps,
  requestedAsOf: number,
  enterpriseId: number,
  clientId: number,
): Promise<ClientCollectionDetails> {
  const asOf = resolveAsOf(requestedAsOf);
  const [lines, toolsByClient] = await Promise.all([
    loadS40Lines(deps.entryModel, enterpriseId, clientId),
    loadToolsOnHand(deps, asOf, enterpriseId, clientId),
  ]);
  const { balance, advance, unpaid } = allocatePayments(lines);

  const documents = unpaid.length
    ? await deps.documentModel.findAll({
        where: { id: unpaid.map((doc) => doc.docId) },
        include: [DocValues],
      })
    : [];
  const valuesByDoc = new Map(
    documents.map((doc) => [Number(doc.id), doc.docValues]),
  );

  const subjects = await loadReferences(
    Array.from(
      new Set(
        lines
          .map((line) => line.subjectId)
          .filter((id): id is number => id != null),
      ),
    ),
  );
  const subjectName = (id: number | null) => {
    const ref = id != null ? subjects.get(id) : undefined;
    // Второе субконто бывает и кассой, и доставщиком: показываем только товар/услугу
    return ref?.typeReference === TypeReference.TMZ ||
      ref?.typeReference === TypeReference.SERVICES
      ? ref.name
      : "";
  };

  let running = 0;
  const history: ClientCollectionHistoryRow[] = [...lines]
    .sort(
      (a, b) =>
        a.date - b.date ||
        a.docId - b.docId ||
        b.amount - a.amount ||
        a.entryId - b.entryId,
    )
    .map((line) => {
      running = round2(running + line.amount);
      return {
        entryId: line.entryId,
        docId: line.docId,
        date: line.date,
        documentType: line.documentType,
        subject: subjectName(line.subjectId),
        description: line.description,
        charge: line.amount > 0 ? round2(line.amount) : 0,
        payment: line.amount < 0 ? round2(-line.amount) : 0,
        balance: running,
      };
    });

  const tools = (toolsByClient.get(clientId) ?? []).sort(
    (a, b) => a.settlementDate - b.settlementDate,
  );
  const rentOnHand = sumRent(tools);

  return {
    reportType: "CLIENT_COLLECTION_CLIENT",
    asOf,
    clientId,
    balance,
    advance,
    rentOnHand,
    toDemand: round2(Math.max(0, balance + rentOnHand)),
    unpaid: unpaid.map((doc) => ({
      ...doc,
      comment: valuesByDoc.get(doc.docId)?.comment || "",
      debtComment: valuesByDoc.get(doc.docId)?.debtComment || "",
    })),
    tools,
    history,
  };
}
