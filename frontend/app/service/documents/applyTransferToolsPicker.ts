import {
  DocTableItem,
  DocumentModel,
  getIncomeItems,
  TransferToolsPreviewRow,
} from '@/app/interfaces/document.interface';
import {
  buildTransferToolsRow,
  enrichTransferToolsRow,
  recalcTransferToolsRowTotals,
} from '@/app/service/documents/buildTransferToolsRow';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface TransferPickerSelectionRow extends TransferToolsPreviewRow {
  remainQty: number;
  transferQty: number;
}

export const getDocAllocatedQty = (
  allItems: DocTableItem[],
  analiticId: number,
): number =>
  round2(
    allItems
      .filter((item) => item.analiticId === analiticId)
      .reduce((sum, item) => sum + (Number(item.count) || 0), 0),
  );

export const getTransferPickerRemainQty = (
  previewRow: Pick<TransferToolsPreviewRow, 'analiticId' | 'count'>,
  allItems: DocTableItem[],
): number => {
  const stockRemain = Number(previewRow.count) || 0;
  const allocated = getDocAllocatedQty(allItems, previewRow.analiticId);
  return Math.max(0, round2(stockRemain - allocated));
};

const isIssueLine = (item: DocTableItem) =>
  item.tableType !== 'return' &&
  item.tableType !== 'brak' &&
  item.tableType !== 'sale' &&
  item.tableType !== 'tovar' &&
  (!item.tableType || item.tableType === 'income');

/** Количество уже лежащее в строках выдачи. Продажные строки не входят. */
export const getTransferIssueQty = (
  allItems: DocTableItem[],
  analiticId: number,
): number =>
  round2(
    getIncomeItems(allItems)
      .filter((item) => item.analiticId === analiticId)
      .reduce((sum, item) => sum + (Number(item.count) || 0), 0),
  );

/**
 * Корзина — текущий состав выдачи.
 * remainQty здесь потолок: складской остаток, без вычета документа.
 * transferQty — количество, которое уже стоит в документе.
 */
export const buildTransferPickerRowsFromPreview = (
  previewRows: TransferToolsPreviewRow[],
  allDocItems: DocTableItem[],
): TransferPickerSelectionRow[] =>
  previewRows
    .map((row) => {
      const stockQty = Number(row.count) || 0;
      const issueQty = getTransferIssueQty(allDocItems, row.analiticId);
      return {
        ...row,
        remainQty: stockQty,
        transferQty: Math.min(issueQty, stockQty),
      };
    })
    .filter((row) => row.remainQty > 0 || row.transferQty > 0);

export const mergeTransferPickerSelectionsIntoDocument = async (
  currentDocument: DocumentModel,
  selections: TransferPickerSelectionRow[],
  token: string | undefined,
  enterpriseId: number | null | undefined,
): Promise<{ docTableItems: DocTableItem[]; addedCount: number } | { error: string }> => {
  const toApply = selections.filter((row) => (Number(row.transferQty) || 0) > 0);
  if (!toApply.length) {
    return { error: 'Укажите количество хотя бы для одной строки' };
  }

  for (const row of toApply) {
    const transferQty = Number(row.transferQty) || 0;
    if (transferQty > row.remainQty + 0.0001) {
      return { error: 'Количество не может превышать остаток' };
    }
  }

  const documentDate = Number(currentDocument?.date) || Date.now();
  let docTableItems = [...(currentDocument.docTableItems || [])];
  let addedCount = 0;

  for (const selection of toApply) {
    const transferQty = Number(selection.transferQty) || 0;
    const existingIndex = docTableItems.findIndex(
      (item) => item.analiticId === selection.analiticId,
    );

    const selectionHourly = Number(selection.hourlyTariff) || 0;
    const selectionDaily = Number(selection.dailyTariff) || 0;

    if (existingIndex >= 0) {
      const existing = docTableItems[existingIndex];
      const newCount = round2((Number(existing.count) || 0) + transferQty);
      const withCost = {
        ...existing,
        costPrice: Number(selection.costPrice) || Number(existing.costPrice) || 0,
        hourlyTariff: selectionHourly || Number(existing.hourlyTariff) || 0,
        dailyTariff: selectionDaily || Number(existing.dailyTariff) || 0,
        toolCategory: selection.toolCategory ?? existing.toolCategory ?? null,
      };
      const recalced = recalcTransferToolsRowTotals(withCost, newCount);
      docTableItems[existingIndex] = await enrichTransferToolsRow(
        recalced,
        documentDate,
        token,
        enterpriseId,
        selectionHourly,
        selectionDaily,
        selection.toolCategory,
      );
    } else {
      const base = buildTransferToolsRow({
        analiticId: selection.analiticId,
        count: transferQty,
        costPrice: Number(selection.costPrice) || 0,
        hourlyTariff: selectionHourly,
        dailyTariff: selectionDaily,
        toolCategory: selection.toolCategory,
        balance: Number(selection.balance) || 0,
      });
      const enriched = await enrichTransferToolsRow(
        base,
        documentDate,
        token,
        enterpriseId,
        selectionHourly,
        selectionDaily,
        selection.toolCategory,
      );
      docTableItems = [...docTableItems, enriched];
      addedCount += 1;
    }
  }

  return { docTableItems, addedCount };
};

/** Записывает корзину как итог строк выдачи: замена, добавление и удаление. Сложение не используется. */
export const syncTransferPickerSelectionsIntoDocument = async (
  currentDocument: DocumentModel,
  selections: TransferPickerSelectionRow[],
  token: string | undefined,
  enterpriseId: number | null | undefined,
): Promise<{ docTableItems: DocTableItem[]; addedCount: number } | { error: string }> => {
  for (const row of selections) {
    const transferQty = Number(row.transferQty) || 0;
    const stockQty = Number(row.remainQty) || Number(row.count) || 0;
    if (transferQty > stockQty + 0.0001) {
      return { error: 'Количество не может превышать остаток' };
    }
  }

  const documentDate = Number(currentDocument?.date) || Date.now();
  let docTableItems = [...(currentDocument.docTableItems || [])];
  let addedCount = 0;

  for (const selection of selections) {
    const transferQty = round2(Number(selection.transferQty) || 0);
    const selectionHourly = Number(selection.hourlyTariff) || 0;
    const selectionDaily = Number(selection.dailyTariff) || 0;
    const incomeIndexes: number[] = [];
    docTableItems.forEach((item, index) => {
      if (item.analiticId === selection.analiticId && isIssueLine(item)) {
        incomeIndexes.push(index);
      }
    });

    if (transferQty <= 0) {
      if (!incomeIndexes.length) continue;
      const drop = new Set(incomeIndexes);
      docTableItems = docTableItems.filter((_, index) => !drop.has(index));
      continue;
    }

    if (!incomeIndexes.length) {
      const base = buildTransferToolsRow({
        analiticId: selection.analiticId,
        count: transferQty,
        costPrice: Number(selection.costPrice) || 0,
        hourlyTariff: selectionHourly,
        dailyTariff: selectionDaily,
        toolCategory: selection.toolCategory,
        balance: Number(selection.balance) || 0,
      });
      const enriched = await enrichTransferToolsRow(
        base,
        documentDate,
        token,
        enterpriseId,
        selectionHourly,
        selectionDaily,
        selection.toolCategory,
      );
      docTableItems = [...docTableItems, enriched];
      addedCount += 1;
      continue;
    }

    const firstIndex = incomeIndexes[0];
    const existing = docTableItems[firstIndex];
    const withCost = {
      ...existing,
      costPrice: Number(selection.costPrice) || Number(existing.costPrice) || 0,
      hourlyTariff: selectionHourly || Number(existing.hourlyTariff) || 0,
      dailyTariff: selectionDaily || Number(existing.dailyTariff) || 0,
      toolCategory: selection.toolCategory ?? existing.toolCategory ?? null,
    };
    const recalced = recalcTransferToolsRowTotals(withCost, transferQty);
    const enriched = await enrichTransferToolsRow(
      recalced,
      documentDate,
      token,
      enterpriseId,
      selectionHourly,
      selectionDaily,
      selection.toolCategory,
    );
    const dropExtras = new Set(incomeIndexes.slice(1));
    docTableItems = docTableItems
      .map((item, index) => (index === firstIndex ? enriched : item))
      .filter((_, index) => !dropExtras.has(index));
  }

  const incomeOrder = selections
    .filter((row) => (Number(row.transferQty) || 0) > 0)
    .map((row) => row.analiticId);
  const incomeByAnalitic = new Map<number, DocTableItem>();
  const nonIncome: DocTableItem[] = [];
  for (const item of docTableItems) {
    if (isIssueLine(item) && item.analiticId) {
      if (!incomeByAnalitic.has(item.analiticId)) {
        incomeByAnalitic.set(item.analiticId, item);
      }
      continue;
    }
    nonIncome.push(item);
  }
  const orderedIncome: DocTableItem[] = [];
  const placed = new Set<number>();
  for (const id of incomeOrder) {
    const item = incomeByAnalitic.get(id);
    if (!item || placed.has(id)) continue;
    orderedIncome.push(item);
    placed.add(id);
  }
  for (const [id, item] of incomeByAnalitic) {
    if (placed.has(id)) continue;
    orderedIncome.push(item);
  }
  docTableItems = [...orderedIncome, ...nonIncome];

  return { docTableItems, addedCount };
};
