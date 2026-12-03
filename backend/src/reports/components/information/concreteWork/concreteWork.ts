import { Op } from "sequelize";
import { Document } from "src/documents/document.model";
import { DocValues } from "src/docValues/docValues.model";
import { DocSTATUS, DocumentType } from "src/interfaces/document.interface";

export type ConcreteWorkLine = {
  documentId: number;
  date: number;
  departmentId: number;
  departmentName: string;
  workerId: number;
  workerName: string;
  serviceId: number;
  serviceName: string;
  cashId: number;
  cashName: string;
  revenue: number;
  percent: number;
  salary: number;
  companyShare: number;
  comment: string;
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

export const concreteWork = async (
  data: any[],
  startDate: number | null,
  endDate: number | null,
  enterpriseId?: number | null,
): Promise<{ reportType: string; values: { lines: ConcreteWorkLine[] } }> => {
  if (!startDate || !endDate) {
    return { reportType: "ConcreteWork", values: { lines: [] } };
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
  const lines: ConcreteWorkLine[] = [];

  for (const doc of docs) {
    const values = doc.docValues;
    const revenue = Number(values?.total) || 0;
    if (!(revenue > 0)) continue;
    const percentRaw = Number(values?.revenuePercent);
    const percent = Number.isFinite(percentRaw) ? percentRaw : 0;
    const salary = round2((revenue * percent) / 100);
    const departmentId = Number(values?.senderId) || 0;
    const workerId = Number(values?.analiticId) || 0;
    const serviceId = Number(values?.productForChargeId) || 0;
    const cashId = Number(values?.receiverId) || 0;
    lines.push({
      documentId: Number(doc.id),
      date: Number(doc.date) || 0,
      departmentId,
      departmentName: names.get(departmentId) || "",
      workerId,
      workerName: names.get(workerId) || "",
      serviceId,
      serviceName: names.get(serviceId) || "",
      cashId,
      cashName: names.get(cashId) || "",
      revenue,
      percent,
      salary,
      companyShare: round2(revenue - salary),
      comment: String(values?.comment || "").trim(),
    });
  }

  return { reportType: "ConcreteWork", values: { lines } };
};
