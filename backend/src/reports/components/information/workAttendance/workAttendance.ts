import { Op } from "sequelize";
import { Document } from "src/documents/document.model";
import { DocTableItems } from "src/docTableItems/docTableItems.model";
import { roundHours } from "src/documents/helper/workHours";
import { DocSTATUS, DocumentType } from "src/interfaces/document.interface";

export type WorkAttendanceLine = {
  documentId: number;
  date: number;
  arrivalMinutes: number | null;
  departureMinutes: number | null;
  hours: number;
};

export type WorkAttendanceWorker = {
  workerId: number;
  name: string;
  hours: number;
  days: number;
  lines: WorkAttendanceLine[];
};

export type WorkAttendanceValues = {
  workers: WorkAttendanceWorker[];
  totalHours: number;
};

const emptyValues = (): WorkAttendanceValues => ({
  workers: [],
  totalHours: 0,
});

function nameById(data: any[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const item of data || []) {
    const id = Number(item?.id);
    if (!Number.isFinite(id) || id <= 0 || !item?.name) continue;
    map.set(id, String(item.name));
  }
  return map;
}

export const workAttendance = async (
  data: any[],
  startDate: number | null,
  endDate: number | null,
  enterpriseId?: number | null,
): Promise<{ reportType: string; values: WorkAttendanceValues }> => {
  if (!startDate || !endDate) {
    return { reportType: "WorkAttendance", values: emptyValues() };
  }

  const where: any = {
    documentType: DocumentType.WorkAttendance,
    docStatus: DocSTATUS.PROVEDEN,
    date: { [Op.gte]: startDate, [Op.lte]: endDate },
  };
  if (enterpriseId !== undefined && enterpriseId !== null) {
    where.enterpriseId = enterpriseId;
  }

  const docs = await Document.findAll({
    where,
    include: [DocTableItems],
    order: [["date", "ASC"]],
  });

  const names = nameById(data);
  const byWorker = new Map<number, WorkAttendanceWorker>();

  for (const doc of docs) {
    const date = Number(doc.date) || 0;
    const documentId = Number(doc.id);
    for (const line of doc.docTableItems || []) {
      const workerId = Number(line.analiticId) || 0;
      const hours = Number(line.count) || 0;
      if (workerId <= 0 || !(hours > 0)) continue;

      let worker = byWorker.get(workerId);
      if (!worker) {
        worker = {
          workerId,
          name: names.get(workerId) || "",
          hours: 0,
          days: 0,
          lines: [],
        };
        byWorker.set(workerId, worker);
      }

      worker.lines.push({
        documentId,
        date,
        arrivalMinutes:
          line.arrivalMinutes == null ? null : Number(line.arrivalMinutes),
        departureMinutes:
          line.departureMinutes == null ? null : Number(line.departureMinutes),
        hours: roundHours(hours),
      });
    }
  }

  const workers = Array.from(byWorker.values()).map((worker) => {
    worker.lines.sort(
      (left, right) =>
        left.date - right.date || left.documentId - right.documentId,
    );
    const documents = new Set(worker.lines.map((line) => line.documentId));
    worker.days = documents.size;
    worker.hours = roundHours(
      worker.lines.reduce((sum, line) => sum + line.hours, 0),
    );
    return worker;
  });

  workers.sort(
    (left, right) =>
      left.name.localeCompare(right.name, "ru") || left.workerId - right.workerId,
  );

  return {
    reportType: "WorkAttendance",
    values: {
      workers,
      totalHours: roundHours(
        workers.reduce((sum, worker) => sum + worker.hours, 0),
      ),
    },
  };
};
