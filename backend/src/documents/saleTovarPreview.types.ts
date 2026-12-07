export interface SaleTovarPreviewRow {
  analiticId: number;
  count: number;
  balance: number;
  costPrice: number;
  costTotal: number;
  /** Продажная цена: периодический firstPrice («Сотиш нархи»). */
  salePrice: number;
}
