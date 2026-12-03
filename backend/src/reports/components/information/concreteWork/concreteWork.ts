import { Op } from "sequelize";
import { Document } from "src/documents/document.model";
import { DocValues } from "src/docValues/docValues.model";
import { Entry } from "src/entries/entry.model";
import { EntriesService } from "src/entries/entries.service";
import { DocSTATUS, DocumentType } from "src/interfaces/document.interface";
import { Schet } from "src/interfaces/report.interface";

const REPORT_TIMEZONE = "Asia/Tashkent";

export type ConcreteWorkJob = {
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

export type ConcreteWorkPayment = {
  documentId: number;
  cashName: string;
  amount: number;
  kind: "salary" | "advance";
  comment: string;
};

export type ConcreteWorkDay = {
  day: string;
  date: number;
  revenue: number;
  salary: number;
  cashReceived: number;
  jobs: ConcreteWorkJob[];
  payments: ConcreteWorkPayment[];
};

export type ConcreteWorkWorker = {
  workerId: number;
  workerName: string;
  /** Знак как у остатка S67: плюс — предприятие должно, минус — аванс сотрудника. */
  opening: number;
  accrued: number;
  cashReceived: number;
  closing: number;
  days: ConcreteWorkDay[];
};

export type ConcreteWorkTotals = {
  opening: number;
  accrued: number;
  cashReceived: number;
  closing: number;
  revenue: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

function nameById(data: any[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const item of data || []) {
    const id = Number(item?.id);
    if (!Number.isFinite(id) || id <= 0 || !item?.name) continue;
    map.set(id, String(item.name));
  }
  return map;
}

function dayKey(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

function entryTotal(entry: Entry): number {
  const raw = entry.total ?? (entry as any).dataValues?.total;
  return Number(raw) || 0;
}

function entryDate(entry: Entry): number {
  return Number(entry.date ?? (entry as any).dataValues?.date) || 0;
}

function entryField<T>(entry: Entry, key: keyof Entry): T {
  const value = (entry as any)[key] ?? (entry as any).dataValues?.[key];
  return value as T;
}

export const concreteWork = async (
  data: any[],
  startDate: number | null,
  endDate: number | null,
  enterpriseId: number | null | undefined,
  entriesService: EntriesService,
): Promise<{
  reportType: string;
  values: { workers: ConcreteWorkWorker[]; totals: ConcreteWorkTotals };
}> => {
  const emptyTotals = (): ConcreteWorkTotals => ({
    opening: 0,
    accrued: 0,
    cashReceived: 0,
    closing: 0,
    revenue: 0,
  });
  if (!startDate || !endDate) {
    return { reportType: "ConcreteWork", values: { workers: [], totals: emptyTotals() } };
  }

  const where: any = {
    documentType: DocumentType.ConcreteWork,
    docStatus: DocSTATUS.PROVEDEN,
    date: { [Op.gte]: startDate, [Op.lte]: endDate },
  };
  if (enterpriseId !== undefined && enterpriseId !== null) {
    where.enterpriseId = enterpriseId;
  }

  const docs = await Document.findAll({
    where,
    include: [DocValues],
    order: [["date", "ASC"]],
  });

  const names = nameById(data);
  const jobsByWorker = new Map<number, { date: number; job: ConcreteWorkJob }[]>();

  for (const doc of docs) {
    const values = doc.docValues;
    const revenue = Number(values?.total) || 0;
    if (!(revenue > 0)) continue;
    const workerId = Number(values?.analiticId) || 0;
    if (workerId <= 0) continue;
    const percentRaw = Number(values?.revenuePercent);
    const percent = Number.isFinite(percentRaw) ? percentRaw : 0;
    const salary = round2((revenue * percent) / 100);
    const departmentId = Number(values?.senderId) || 0;
    const serviceId = Number(values?.productForChargeId) || 0;
    const cashId = Number(values?.receiverId) || 0;
    const list = jobsByWorker.get(workerId) || [];
    list.push({
      date: Number(doc.date) || 0,
      job: {
        documentId: Number(doc.id),
        serviceName: names.get(serviceId) || "",
        departmentName: names.get(departmentId) || "",
        cashName: names.get(cashId) || "",
        revenue,
        percent,
        salary,
        companyShare: round2(revenue - salary),
        comment: String(values?.comment || "").trim(),
      },
    });
    jobsByWorker.set(workerId, list);
  }

  const workerIds = Array.from(jobsByWorker.keys());
  const entries = await entriesService.findS67ByWorkers(
    workerIds,
    endDate,
    enterpriseId,
  );

  const openingByWorker = new Map<number, number>();
  const paymentsByWorker = new Map<
    number,
    { date: number; payment: ConcreteWorkPayment }[]
  >();

  for (const entry of entries) {
    const total = entryTotal(entry);
    if (!total) continue;
    const date = entryDate(entry);
    const debet = entryField<string>(entry, "debet");
    const kredit = entryField<string>(entry, "kredit");
    const debitWorker = Number(entryField(entry, "debetFirstSubcontoId")) || 0;
    const creditWorker = Number(entryField(entry, "kreditFirstSubcontoId")) || 0;
    const documentType = entryField<string>(entry, "documentType");
    const documentId = Number(entryField(entry, "docId")) || 0;
    const cashId = Number(entryField(entry, "debetSecondSubcontoId")) || 0;
    const comment = String(entryField(entry, "description") || "").trim();

    const touches = new Set<number>();
    if (debet === Schet.S67 && jobsByWorker.has(debitWorker)) touches.add(debitWorker);
    if (kredit === Schet.S67 && jobsByWorker.has(creditWorker)) touches.add(creditWorker);

    for (const workerId of touches) {
      const isDebit = debet === Schet.S67 && debitWorker === workerId;
      const isCredit = kredit === Schet.S67 && creditWorker === workerId;
      if (date < startDate) {
        const delta = (isCredit ? total : 0) - (isDebit ? total : 0);
        openingByWorker.set(workerId, (openingByWorker.get(workerId) || 0) + delta);
        continue;
      }
      if (
        isDebit &&
        (documentType === DocumentType.LeaveCash ||
          documentType === DocumentType.Advance)
      ) {
        const list = paymentsByWorker.get(workerId) || [];
        list.push({
          date,
          payment: {
            documentId,
            cashName: names.get(cashId) || "",
            amount: round2(total),
            kind: documentType === DocumentType.Advance ? "advance" : "salary",
            comment,
          },
        });
        paymentsByWorker.set(workerId, list);
      }
    }
  }

  const workers: ConcreteWorkWorker[] = workerIds.map((workerId) => {
    const jobs = jobsByWorker.get(workerId) || [];
    const payments = paymentsByWorker.get(workerId) || [];
    const days = new Map<string, ConcreteWorkDay>();

    const ensureDay = (ms: number): ConcreteWorkDay => {
      const key = dayKey(ms);
      let day = days.get(key);
      if (!day) {
        day = {
          day: key,
          date: ms,
          revenue: 0,
          salary: 0,
          cashReceived: 0,
          jobs: [],
          payments: [],
        };
        days.set(key, day);
      }
      if (ms > 0 && (day.date <= 0 || ms < day.date)) day.date = ms;
      return day;
    };

    for (const item of jobs) {
      const day = ensureDay(item.date);
      day.jobs.push(item.job);
      day.revenue = round2(day.revenue + item.job.revenue);
      day.salary = round2(day.salary + item.job.salary);
    }
    for (const item of payments) {
      const day = ensureDay(item.date);
      day.payments.push(item.payment);
      day.cashReceived = round2(day.cashReceived + item.payment.amount);
    }

    const accrued = round2(jobs.reduce((sum, item) => sum + item.job.salary, 0));
    const cashReceived = round2(
      payments.reduce((sum, item) => sum + item.payment.amount, 0),
    );
    const opening = round2(openingByWorker.get(workerId) || 0);

    return {
      workerId,
      workerName: names.get(workerId) || "",
      opening,
      accrued,
      cashReceived,
      closing: round2(opening + accrued - cashReceived),
      days: Array.from(days.values()).sort((a, b) => a.day.localeCompare(b.day)),
    };
  });

  workers.sort((a, b) => a.workerName.localeCompare(b.workerName, "ru"));

  const totals = workers.reduce((acc, worker) => {
    acc.opening = round2(acc.opening + worker.opening);
    acc.accrued = round2(acc.accrued + worker.accrued);
    acc.cashReceived = round2(acc.cashReceived + worker.cashReceived);
    acc.closing = round2(acc.closing + worker.closing);
    acc.revenue = round2(
      acc.revenue +
        worker.days.reduce((sum, day) => sum + day.revenue, 0),
    );
    return acc;
  }, emptyTotals());

  return { reportType: "ConcreteWork", values: { workers, totals } };
};
