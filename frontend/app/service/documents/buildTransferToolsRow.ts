import { DocTableItem } from '@/app/interfaces/document.interface';
import { getPereodicValueForDate } from '@/app/service/references/getPereodicValueForDate';

const round2 = (n: number) => Math.round(n * 100) / 100;

export type ToolTariffPriceName = 'firstPrice' | 'secondPrice' | 'thirdPrice';

/** Periodic price on date, else fallback. */
export const resolveToolHourlyTariff = async (
  referenceId: number,
  documentDate: number,
  token: string | undefined,
  enterpriseId: number | null | undefined,
  fallbackPrice?: number | null,
  priceName: ToolTariffPriceName = 'firstPrice',
): Promise<number> => {
  const periodic = await getPereodicValueForDate(
    referenceId,
    priceName,
    documentDate,
    token,
    enterpriseId ?? undefined,
  );
  if (Number(periodic) > 0) return Number(periodic);
  return Number(fallbackPrice) || 0;
};

const clientDailyRent = (dailyTariff: number, count: number) =>
  round2(dailyTariff * count);

export const buildTransferToolsRow = (params: {
  analiticId: number;
  count: number;
  costPrice: number;
  hourlyTariff: number;
  dailyTariff?: number;
  toolCategory?: string | null;
  balance?: number;
}): DocTableItem => {
  const count = Number(params.count) || 0;
  const costPrice = Number(params.costPrice) || 0;
  const costTotal = round2(costPrice * count);
  const hourlyTariff = Number(params.hourlyTariff) || 0;
  const dailyTariff = Number(params.dailyTariff) || 0;

  return {
    analiticId: params.analiticId,
    balance: params.balance ?? 0,
    count,
    price: costPrice,
    total: costTotal,
    costPrice,
    costTotal,
    hourlyTariff,
    dailyTariff,
    tariffIsDaily: true,
    toolCategory: params.toolCategory ?? null,
    dailyRent: clientDailyRent(dailyTariff, count),
  };
};

/** Снимок часовой (firstPrice) и дневной (thirdPrice) ставок на дату документа. */
export const enrichTransferToolsRow = async (
  item: DocTableItem,
  documentDate: number,
  token: string | undefined,
  enterpriseId: number | null | undefined,
  fallbackHourly?: number | null,
  fallbackDaily?: number | null,
  toolCategory?: string | null,
): Promise<DocTableItem> => {
  const [hourlyTariff, dailyTariff] = await Promise.all([
    resolveToolHourlyTariff(
      item.analiticId,
      documentDate,
      token,
      enterpriseId,
      fallbackHourly,
      'firstPrice',
    ),
    resolveToolHourlyTariff(
      item.analiticId,
      documentDate,
      token,
      enterpriseId,
      fallbackDaily,
      'thirdPrice',
    ),
  ]);
  const count = Number(item.count) || 0;
  const costPrice = Number(item.costPrice) || 0;
  const costTotal = round2(costPrice * count);
  const category = toolCategory ?? item.toolCategory ?? null;

  return {
    ...item,
    costPrice,
    costTotal,
    hourlyTariff,
    dailyTariff,
    tariffIsDaily: true,
    toolCategory: category,
    dailyRent: clientDailyRent(dailyTariff, count),
    total: costTotal,
    price: costPrice,
  };
};

export const recalcTransferToolsRowTotals = (
  item: DocTableItem,
  newCount: number,
): DocTableItem => {
  const count = Number(newCount) || 0;
  const costPrice = Number(item.costPrice) || 0;
  const hourlyTariff = Number(item.hourlyTariff) || 0;
  const dailyTariff = Number(item.dailyTariff) || 0;
  const costTotal = round2(costPrice * count);
  const dailyRent = item.tariffIsDaily
    ? clientDailyRent(dailyTariff, count)
    : round2(hourlyTariff * count * 24);

  return {
    ...item,
    count,
    costPrice,
    costTotal,
    price: costPrice,
    total: costTotal,
    hourlyTariff,
    dailyTariff,
    dailyRent,
  };
};

export const recalcTransferToolsTableTariffs = async (
  items: DocTableItem[] | undefined,
  documentDate: number,
  token: string | undefined,
  enterpriseId: number | null | undefined,
): Promise<DocTableItem[]> => {
  if (!items?.length) {
    return items || [];
  }

  return Promise.all(
    items.map((item) => {
      if (
        item.tableType === 'sale' ||
        item.tableType === 'tovar' ||
        !item.analiticId ||
        Number(item.analiticId) <= 0
      ) {
        return item;
      }
      return enrichTransferToolsRow(
        item,
        documentDate,
        token,
        enterpriseId,
        item.hourlyTariff,
        item.dailyTariff,
        item.toolCategory,
      );
    }),
  );
};
