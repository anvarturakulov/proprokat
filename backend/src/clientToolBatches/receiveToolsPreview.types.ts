export interface ReceiveToolsPreviewRow {
  analiticId: number;
  count: number;
  price: number;
  total: number;
  costPrice: number;
  costTotal: number;
  balance: number;
  hourlyTariff: number;
  dailyTariff: number;
  tariffIsDaily: boolean;
  toolCategory?: string | null;
  rentSum: number;
  sourceTransferDocId: number;
  settlementDate: number;
  transferDocNumber: string;
  tableType: "return";
}
