import {
  DocTableItem,
  DocumentModel,
  SaleTovarPreviewRow,
} from '@/app/interfaces/document.interface';

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface SaleTovarPickerSelectionRow extends SaleTovarPreviewRow {
  remainQty: number;
  saleQty: number;
}

const docQtyForProduct = (allItems: DocTableItem[], analiticId: number) =>
  round2(
    allItems
      .filter((item) => item.analiticId === analiticId)
      .reduce((sum, item) => sum + (Number(item.count) || 0), 0),
  );

/**
 * Корзина — текущий состав продажи.
 * remainQty — складской остаток, потолок количества.
 * saleQty — количество, которое уже стоит в документе.
 */
export const buildSaleTovarPickerRowsFromPreview = (
  previewRows: SaleTovarPreviewRow[],
  allDocItems: DocTableItem[],
): SaleTovarPickerSelectionRow[] =>
  previewRows
    .map((row) => {
      const stockQty = Number(row.count) || 0;
      const inDocument = docQtyForProduct(allDocItems, row.analiticId);
      return {
        ...row,
        remainQty: stockQty,
        saleQty: Math.min(inDocument, stockQty),
      };
    })
    .filter((row) => row.remainQty > 0 || row.saleQty > 0);

const lineIndexes = (items: DocTableItem[], analiticId: number) => {
  const indexes: number[] = [];
  items.forEach((item, index) => {
    if (item.analiticId === analiticId) indexes.push(index);
  });
  return indexes;
};

/** Записывает корзину как итог строк продажи: замена, добавление и удаление. */
export const syncSaleTovarPickerSelectionsIntoDocument = (
  currentDocument: DocumentModel,
  selections: SaleTovarPickerSelectionRow[],
): { docTableItems: DocTableItem[]; addedCount: number } | { error: string } => {
  for (const row of selections) {
    const saleQty = Number(row.saleQty) || 0;
    const stockQty = Number(row.remainQty) || Number(row.count) || 0;
    if (saleQty > stockQty + 0.0001) {
      return { error: 'Количество не может превышать остаток' };
    }
  }

  let docTableItems = [...(currentDocument.docTableItems || [])];
  let addedCount = 0;

  for (const selection of selections) {
    const saleQty = round2(Number(selection.saleQty) || 0);
    const salePrice = Number(selection.salePrice) || 0;
    const costPrice = Number(selection.costPrice) || 0;
    const indexes = lineIndexes(docTableItems, selection.analiticId);

    if (saleQty <= 0) {
      if (!indexes.length) continue;
      const drop = new Set(indexes);
      docTableItems = docTableItems.filter((_, index) => !drop.has(index));
      continue;
    }

    if (!indexes.length) {
      if (salePrice <= 0) {
        return { error: 'Сотиш нархи топилмади' };
      }
      docTableItems = [
        ...docTableItems,
        {
          analiticId: selection.analiticId,
          count: saleQty,
          balance: Number(selection.balance) || 0,
          price: salePrice,
          total: round2(salePrice * saleQty),
          costPrice,
          costTotal: round2(costPrice * saleQty),
        },
      ];
      addedCount += 1;
      continue;
    }

    const firstIndex = indexes[0];
    const existing = docTableItems[firstIndex];
    const price =
      Number(existing.price) > 0 ? Number(existing.price) : salePrice;
    const updated: DocTableItem = {
      ...existing,
      count: saleQty,
      balance: Number(selection.balance) || Number(existing.balance) || 0,
      price,
      total: round2(price * saleQty),
      costPrice,
      costTotal: round2(costPrice * saleQty),
    };
    const dropExtras = new Set(indexes.slice(1));
    docTableItems = docTableItems
      .map((item, index) => (index === firstIndex ? updated : item))
      .filter((_, index) => !dropExtras.has(index));
  }

  const order = selections
    .filter((row) => (Number(row.saleQty) || 0) > 0)
    .map((row) => row.analiticId);
  const selectedIds = new Set(selections.map((row) => row.analiticId));
  const byId = new Map<number, DocTableItem>();
  const untouched: DocTableItem[] = [];
  for (const item of docTableItems) {
    if (selectedIds.has(item.analiticId)) {
      if (item.analiticId && !byId.has(item.analiticId)) {
        byId.set(item.analiticId, item);
      }
      continue;
    }
    untouched.push(item);
  }
  const ordered: DocTableItem[] = [];
  for (const id of order) {
    const item = byId.get(id);
    if (!item) continue;
    ordered.push(item);
  }

  return { docTableItems: [...ordered, ...untouched], addedCount };
};
