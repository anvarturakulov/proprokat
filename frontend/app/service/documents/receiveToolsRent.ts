import {
  DocTableItem,
  getBrakItems,
  getReturnItems,
  getSaleItems,
  getTovarItems,
  ReceiveToolsPreviewRow,
} from '@/app/interfaces/document.interface';
import {
  billableRentDays,
  calcClientToolRent,
  calcPartnerToolRent,
  MIN_RENT_HOURS,
  rawRentHours,
  roundRent,
} from '@/app/service/documents/clientRentCalc';

export { MIN_RENT_HOURS };

const round2 = roundRent;

export function clampRentHours(hours: number): number {
  return round2(Math.max(MIN_RENT_HOURS, hours));
}

export function getReceiveToolsReturnDateTime(document: {
  date?: number;
  docValues?: { returnDateTime?: number };
}): number {
  return (
    Number(document?.docValues?.returnDateTime) ||
    Number(document?.date) ||
    0
  );
}

export function getHoursFromSettlement(
  item: DocTableItem,
  returnDateTime: number,
): number | null {
  const settlementDate = Number(item.settlementDate) || 0;
  if (settlementDate > 0 && returnDateTime > 0) {
    return rawRentHours(settlementDate, returnDateTime);
  }
  return null;
}

export function getReceiveToolsRentHours(
  item: DocTableItem,
  returnDateTime: number,
): number | null {
  if (item.rentHours != null && item.rentHours !== undefined && !Number.isNaN(Number(item.rentHours))) {
    return item.tariffIsDaily ? round2(Math.max(0, Number(item.rentHours))) : clampRentHours(Number(item.rentHours));
  }

  const fromDates = getHoursFromSettlement(item, returnDateTime);
  if (fromDates !== null) {
    return item.tariffIsDaily ? fromDates : clampRentHours(fromDates);
  }

  const hourlyTariff = Number(item.hourlyTariff) || 0;
  const count = Number(item.count) || 0;
  const rentSum = Number(item.rentSum) || 0;
  if (hourlyTariff > 0 && count > 0 && !item.tariffIsDaily) {
    return clampRentHours(rentSum / (hourlyTariff * count));
  }

  return null;
}

export type ReceiveClientLineAmounts = {
  rentHours: number;
  billedHours: number;
  unitRent: number;
  rentSum: number;
  total: number;
};

/** Аренда одной позиции и сумма строки: миқдор × ижара − скидка. */
export function receiveClientLineAmounts(
  item: {
    tariffIsDaily?: boolean;
    settlementDate?: number;
    rentHours?: number;
    count?: number;
    hourlyTariff?: number;
    dailyTariff?: number;
    toolCategory?: string | null;
    price?: number;
  },
  returnDateTime?: number,
): ReceiveClientLineAmounts {
  const settlement = Number(item.settlementDate) || 0;
  const fromDates =
    returnDateTime && settlement > 0
      ? rawRentHours(settlement, returnDateTime)
      : null;
  const dailyFromDates = fromDates !== null;
  const rawHours = dailyFromDates
    ? fromDates
    : item.rentHours != null && !Number.isNaN(Number(item.rentHours))
      ? Number(item.rentHours) || 0
      : 0;

  const unit = calcClientToolRent({
    rawHours,
    count: 1,
    hourlyTariff: Number(item.hourlyTariff) || 0,
    dailyTariff: Number(item.dailyTariff) || 0,
    toolCategory: item.toolCategory,
    tariffIsDaily: true,
    settlementDate: dailyFromDates ? settlement : undefined,
    returnDateTime: dailyFromDates ? returnDateTime : undefined,
  });
  const count = Number(item.count) || 0;
  const price = Number(item.price) || 0;
  const unitRent = unit.rentSum;
  const rentSum = round2(unitRent * count);

  return {
    rentHours: unit.rentHours,
    billedHours: Math.round(unit.rentHours),
    unitRent,
    rentSum,
    total: round2(rentSum - price),
  };
}

export function recalcReceiveToolsReturnRow(
  item: DocTableItem,
  returnDateTime?: number,
): DocTableItem {
  const count = Number(item.count) || 0;
  const costPrice = Number(item.costPrice) || 0;
  const costTotal = round2(costPrice * count);
  const partnerTariff = Number(item.partnerHourlyTariff) || 0;

  if (item.tariffIsDaily === true) {
    const line = receiveClientLineAmounts(item, returnDateTime);
    const elapsed =
      returnDateTime && Number(item.settlementDate) > 0
        ? rawRentHours(Number(item.settlementDate), returnDateTime)
        : line.rentHours;
    return {
      ...item,
      rentHours: line.rentHours,
      rentSum: line.rentSum,
      partnerRentSum: calcPartnerToolRent({
        rawHours: elapsed,
        count,
        partnerHourlyTariff: partnerTariff,
        hourlyTariff: Number(item.hourlyTariff) || 0,
        dailyTariff: Number(item.dailyTariff) || 0,
        toolCategory: item.toolCategory,
        settlementDate: item.settlementDate,
        returnDateTime,
      }).rentSum,
      total: line.total,
      costTotal,
    };
  }

  const fromDates =
    returnDateTime && Number(item.settlementDate) > 0
      ? getHoursFromSettlement(item, returnDateTime)
      : null;
  const rawHours =
    item.rentHours != null &&
    item.rentHours !== undefined &&
    !Number.isNaN(Number(item.rentHours))
      ? Number(item.rentHours) || 0
      : fromDates ?? 0;

  const calc = calcClientToolRent({
    rawHours,
    count,
    hourlyTariff: Number(item.hourlyTariff) || 0,
    dailyTariff: Number(item.dailyTariff) || 0,
    toolCategory: item.toolCategory,
    tariffIsDaily: false,
  });
  const price = Number(item.price) || 0;

  return {
    ...item,
    rentHours: calc.rentHours,
    rentSum: calc.rentSum,
    partnerRentSum: calcPartnerToolRent({
      rawHours,
      count,
      partnerHourlyTariff: partnerTariff,
      hourlyTariff: Number(item.hourlyTariff) || 0,
      dailyTariff: Number(item.dailyTariff) || 0,
      toolCategory: item.toolCategory,
      settlementDate: item.settlementDate,
      returnDateTime,
    }).rentSum,
    total: round2(calc.rentSum - price),
    costTotal,
  };
}

export function buildReceiveToolsReturnRow(
  source: DocTableItem | ReceiveToolsPreviewRow,
  count: number,
  returnDateTime: number,
  options?: { preservePrice?: number },
): DocTableItem {
  const settlementDate = Number(source.settlementDate) || 0;
  const snapshot = source as DocTableItem;
  const hours = rawRentHours(settlementDate, returnDateTime);

  const costPrice = Number(source.costPrice) || 0;

  return recalcReceiveToolsReturnRow(
    {
      analiticId: source.analiticId,
      count,
      price: options?.preservePrice ?? 0,
      total: 0,
      costPrice,
      costTotal: round2(costPrice * count),
      balance: 0,
      hourlyTariff: Number(source.hourlyTariff) || 0,
      dailyTariff: Number(snapshot.dailyTariff) || 0,
      tariffIsDaily: snapshot.tariffIsDaily === true,
      toolCategory: snapshot.toolCategory ?? null,
      partnerHourlyTariff: Number(snapshot.partnerHourlyTariff) || 0,
      rentHours: hours,
      settlementDate,
      sourceTransferDocId: source.sourceTransferDocId,
      tableType: 'return',
    },
    returnDateTime,
  );
}

export function normalizeReceiveToolsReturnRow(
  item: DocTableItem,
  returnDateTime: number,
): DocTableItem {
  return buildReceiveToolsReturnRow(item, Number(item.count) || 0, returnDateTime);
}

export function recalcReceiveToolsReturnTable(
  docTableItems: DocTableItem[] | undefined,
  returnDateTime: number,
): DocTableItem[] {
  if (!docTableItems?.length) {
    return docTableItems || [];
  }

  const recalcedReturn = getReturnItems(docTableItems).map((item) =>
    buildReceiveToolsReturnRow(item, Number(item.count) || 0, returnDateTime, {
      preservePrice: Number(item.price) || 0,
    }),
  );

  return [
    ...recalcedReturn,
    ...getBrakItems(docTableItems),
    ...getSaleItems(docTableItems),
    ...getTovarItems(docTableItems),
  ];
}

export function formatRentHours(hours: number | null): string {
  if (hours === null) return '—';
  return hours.toLocaleString('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatRentDays(hours: number | null): string {
  if (hours === null) return '—';
  return (hours / 24).toLocaleString('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function formatReceiveRentDays(
  item: {
    tariffIsDaily?: boolean;
    settlementDate?: number;
    rentHours?: number;
  },
  returnDateTime: number,
): string {
  const settlement = Number(item.settlementDate) || 0;
  if (item.tariffIsDaily && settlement > 0 && returnDateTime > 0) {
    return String(billableRentDays(settlement, returnDateTime));
  }
  return formatRentDays(Number(item.rentHours) || 0);
}

export const isReceiveToolsReturnRow = (item: DocTableItem): boolean =>
  item.tableType === 'return' || !item.tableType;
