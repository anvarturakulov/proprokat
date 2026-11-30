import { BadRequestException } from "@nestjs/common";
import { Document } from "src/documents/document.model";
import { DocTableItems } from "src/docTableItems/docTableItems.model";
import { EntryCreationAttrs } from "src/entries/entry.model";
import { DocumentType } from "src/interfaces/document.interface";
import { Schet } from "src/interfaces/report.interface";
import { UpdateCreateDocumentDto } from "../../dto/updateCreateDocument.dto";

const REMAIND_DATE = 1735671599000;

const round2 = (value: number): number => Math.round(value * 100) / 100;

type PayrollLine = { analiticId?: number | null; total?: number | null };

export const assertLeaveCashPayroll = (
  senderId: number | null | undefined,
  items: PayrollLine[] | null | undefined,
): PayrollLine[] => {
  if (!Number(senderId)) {
    throw new BadRequestException("Кассани танланг");
  }
  const lines = (items || []).filter(
    (line) => Number(line.analiticId) > 0 || Number(line.total) > 0,
  );
  if (!lines.length) {
    throw new BadRequestException("Ведомостга камида битта ходим қўшинг");
  }
  const seen = new Set<number>();
  lines.forEach((line, index) => {
    const place = index + 1;
    const workerId = Number(line.analiticId) || 0;
    const total = Number(line.total) || 0;
    if (workerId <= 0) {
      throw new BadRequestException(`${place}-қатор: ходимни танланг`);
    }
    if (total <= 0) {
      throw new BadRequestException(`${place}-қатор: суммани киритинг`);
    }
    if (seen.has(workerId)) {
      throw new BadRequestException(`${place}-қатор: ходим такрорланган`);
    }
    seen.add(workerId);
  });
  return lines;
};

export const prepareLeaveCashPayrollDto = (
  dto: UpdateCreateDocumentDto,
): void => {
  if (dto.documentType !== DocumentType.LeaveCash || !dto.docValues?.isPayroll) {
    return;
  }
  const lines = assertLeaveCashPayroll(dto.docValues.senderId, dto.docTableItems);
  const total = round2(
    lines.reduce((sum, line) => sum + Number(line.total), 0),
  );
  dto.docValues.total = total;
  dto.docValues.usd = 0;
  dto.docValues.receiverId = Number(dto.docValues.senderId);
  dto.docValues.analiticId = null;
  dto.docValues.isPayroll = true;
  dto.docValues.isWorker = false;
  dto.docValues.isPartner = false;
  dto.docValues.isClient = false;
  dto.docValues.isMediator = false;
  dto.docValues.isDeliverer = false;
  dto.docValues.isFounder = false;
  dto.docValues.isDepartment = false;
  dto.docTableItems = lines as UpdateCreateDocumentDto["docTableItems"];
};

export const buildLeaveCashPayrollEntries = (
  doc: Document,
): EntryCreationAttrs[] => {
  const cashId = Number(doc.docValues?.senderId) || 0;
  const lines = assertLeaveCashPayroll(
    cashId,
    doc.docTableItems as DocTableItems[],
  );
  const description = (doc.docValues?.comment || "").substring(0, 255);
  const kredit = Number(doc.date) > REMAIND_DATE ? Schet.S50 : Schet.S00;
  const rawOrderId = Number(doc.docValues?.orderId) || 0;
  const orderId = rawOrderId > 0 ? rawOrderId : null;

  return lines.map((line) => {
    const workerId = Number(line.analiticId);
    return {
      date: doc.date,
      documentType: doc.documentType,
      docId: doc.id,
      debet: Schet.S67,
      debetFirstSubcontoId: workerId,
      debetSecondSubcontoId: cashId,
      debetThirdSubcontoId: null,
      kredit,
      kreditFirstSubcontoId: cashId,
      kreditSecondSubcontoId: workerId,
      kreditThirdSubcontoId: null,
      count: 0,
      total: round2(Number(line.total)),
      usd: 0,
      description,
      fullDescription: description,
      orderId,
    };
  });
};
