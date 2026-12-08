export interface SubleaseReceivePreviewRow {
  analiticId: number;
  count: number;
  price: number;
  total: number;
  balance: number;
  hourlyTariff: number;
  dailyTariff: number;
  tariffIsDaily: boolean;
  toolCategory?: string | null;
  partnerHourlyTariff: number;
  rentSum: number;
  partnerRentSum: number;
  sourceTransferDocId: number;
  settlementDate: number;
  transferDocNumber: string;
  partnerId: number;
  partnerStorageId: number;
  tableType: "return";
}
