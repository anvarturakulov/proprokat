import { DocumentType } from "src/interfaces/document.interface";

/** Документы, у которых сумма журнала берётся из табличных строк. */
export const JOURNAL_TABLE_DOCUMENT_TYPES: DocumentType[] = [
  DocumentType.ComeMaterial,
  DocumentType.ComeTools,
  DocumentType.ComeTovar,
  DocumentType.LeaveMaterial,
  DocumentType.LeaveTools,
  DocumentType.LeaveTovar,
  DocumentType.LeaveProd,
  DocumentType.LeaveHalfstuff,
  DocumentType.MoveProd,
  DocumentType.MoveMaterial,
  DocumentType.MoveTools,
  DocumentType.MoveHalfstuff,
  DocumentType.SaleHalfStuff,
  DocumentType.SaleMaterial,
  DocumentType.SaleProd,
  DocumentType.SaleTovar,
  DocumentType.SaleTools,
  DocumentType.ReturnTovarFromClient,
  DocumentType.TransferToolsToClient,
  DocumentType.OrderToolsToClient,
  DocumentType.ReceiveToolsFromClient,
  DocumentType.TransferSubleaseToolsToClient,
  DocumentType.ReceiveSubleaseToolsFromClient,
  DocumentType.ComeOS,
  DocumentType.LeaveOS,
  DocumentType.MoveOS,
  DocumentType.SaleOS,
  DocumentType.AmortizasiyaOS,
];

export function isJournalTableDocument(documentType: string | undefined | null): boolean {
  return JOURNAL_TABLE_DOCUMENT_TYPES.includes(documentType as DocumentType);
}

export type JournalTableRow = {
  tableType?: string | null;
  total?: number | null;
  costTotal?: number | null;
};

/** Строка переданного оборудования, не продажа товара. */
export function isEquipmentIssueRow(tableType?: string | null): boolean {
  return !tableType || tableType === "income";
}

/**
 * Сумма для колонки журнала.
 * Передача инструментов — себестоимость ускун (costTotal, иначе total).
 * Остальные табличные документы — сумма total строк.
 */
export function journalTableTotal(
  documentType: string,
  items: JournalTableRow[] | undefined | null,
): number {
  if (!items?.length) return 0;
  return items.reduce((sum, row) => sum + journalRowAmount(documentType, row), 0);
}

function journalRowAmount(documentType: string, row: JournalTableRow): number {
  if (documentType === DocumentType.TransferToolsToClient) {
    if (!isEquipmentIssueRow(row.tableType)) return 0;
    const cost = Number(row.costTotal) || 0;
    if (cost !== 0) return cost;
    return Number(row.total) || 0;
  }
  if (documentType === DocumentType.ComeProduct) {
    if (!isEquipmentIssueRow(row.tableType)) return 0;
  }
  return Number(row.total) || 0;
}
