export interface TransferToolsPreviewRow {
  analiticId: number;
  count: number;
  balance: number;
  costPrice: number;
  costTotal: number;
  price: number;
  total: number;
  /** Часовой снимок firstPrice. */
  hourlyTariff: number;
  /** Дневная ставка thirdPrice. */
  dailyTariff: number;
  toolCategory: string | null;
}
