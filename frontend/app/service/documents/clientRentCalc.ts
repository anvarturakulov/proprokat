import { getZonedParts } from '@/app/utils/appTime';

/** Минимум для старой часовой формулы и для дневной ветки (1 сутки). */
export const MIN_RENT_HOURS = 24;

const MS_HOUR = 3_600_000;
const MS_DAY = 86_400_000;

export type ClientRentBasis = 'legacy' | 'hour' | 'day';

export const roundRent = (n: number): number => Math.round(n * 100) / 100;

/** Часы между датами без пола в 24 часа. */
export function rawRentHours(
  settlementDate: number,
  returnDateTime: number,
): number {
  const settlement = Number(settlementDate) || 0;
  const ret = Number(returnDateTime) || 0;
  if (settlement <= 0 || ret <= 0) return 0;
  return roundRent(Math.max(0, (ret - settlement) / MS_HOUR));
}

/**
 * Целые дни аренды по календарю Asia/Tashkent.
 * Время выдачи не участвует. День возврата входит, если возврат в 12:00 или позже.
 */
export function billableRentDays(
  settlementDate: number,
  returnDateTime: number,
): number {
  const settlement = Number(settlementDate) || 0;
  const ret = Number(returnDateTime) || 0;
  if (settlement <= 0 || ret <= 0) return 1;
  const start = getZonedParts(settlement);
  const end = getZonedParts(ret);
  if (!start || !end) return 1;
  const daySpan = Math.round(
    (Date.UTC(end.year, end.month - 1, end.day) -
      Date.UTC(start.year, start.month - 1, start.day)) /
      MS_DAY,
  );
  if (daySpan <= 0) return 1;
  return Math.max(1, daySpan + (end.hours >= 12 ? 1 : 0));
}

export function calcClientToolRent(params: {
  rawHours: number;
  count: number;
  hourlyTariff: number;
  dailyTariff: number;
  toolCategory?: string | null;
  tariffIsDaily?: boolean;
  settlementDate?: number | null;
  returnDateTime?: number | null;
}): { rentHours: number; rentSum: number; basis: ClientRentBasis } {
  const count = Number(params.count) || 0;
  const hourlyTariff = Number(params.hourlyTariff) || 0;
  const dailyTariff = Number(params.dailyTariff) || 0;
  const rawHours = roundRent(Math.max(0, Number(params.rawHours) || 0));

  if (!params.tariffIsDaily) {
    const rentHours = roundRent(Math.max(MIN_RENT_HOURS, rawHours));
    return {
      rentHours,
      rentSum: roundRent(rentHours * hourlyTariff * count),
      basis: 'legacy',
    };
  }

  const rentHours = rawHours;
  const settlement = Number(params.settlementDate) || 0;
  const ret = Number(params.returnDateTime) || 0;
  const days =
    settlement > 0 && ret > 0
      ? billableRentDays(settlement, ret)
      : Math.max(1, rentHours / 24);
  const dailySum = roundRent(days * dailyTariff * count);
  // До :30 час не растёт, с :30 — следующий целый час. rentHours остаётся фактическим.
  const billedHours = Math.round(rentHours);
  const hourlySum = roundRent(billedHours * hourlyTariff * count);
  const electric = params.toolCategory === 'ELECTRIC';

  if (!electric || rentHours <= 0) {
    return { rentHours, rentSum: dailySum, basis: 'day' };
  }

  const hasHour = hourlyTariff > 0;
  const hasDay = dailyTariff > 0;
  if (hasHour && hasDay) {
    if (hourlySum <= dailySum) {
      return { rentHours, rentSum: hourlySum, basis: 'hour' };
    }
    return { rentHours, rentSum: dailySum, basis: 'day' };
  }
  if (hasHour) {
    return { rentHours, rentSum: hourlySum, basis: 'hour' };
  }
  return { rentHours, rentSum: dailySum, basis: 'day' };
}

/**
 * Ҳамкор идёт по той же развилке день/час, что и мижоз.
 * Тариф ҳамкора умножается на это число один раз: сутки не равны 24 × тариф.
 */
export function calcPartnerToolRent(params: {
  rawHours: number;
  count: number;
  partnerHourlyTariff: number;
  hourlyTariff: number;
  dailyTariff: number;
  toolCategory?: string | null;
  settlementDate?: number | null;
  returnDateTime?: number | null;
}): { rentHours: number; rentSum: number; basis: ClientRentBasis } {
  const client = calcClientToolRent({
    rawHours: params.rawHours,
    count: params.count,
    hourlyTariff: params.hourlyTariff,
    dailyTariff: params.dailyTariff,
    toolCategory: params.toolCategory,
    tariffIsDaily: true,
    settlementDate: params.settlementDate,
    returnDateTime: params.returnDateTime,
  });
  const rate = Number(params.partnerHourlyTariff) || 0;
  const count = Number(params.count) || 0;
  const rawHours = roundRent(Math.max(0, Number(params.rawHours) || 0));
  const settlement = Number(params.settlementDate) || 0;
  const ret = Number(params.returnDateTime) || 0;
  const days =
    settlement > 0 && ret > 0
      ? billableRentDays(settlement, ret)
      : Math.max(1, rawHours / 24);

  if (client.basis === 'hour') {
    return {
      rentHours: client.rentHours,
      rentSum: roundRent(Math.round(client.rentHours) * rate * count),
      basis: 'hour',
    };
  }
  return {
    rentHours: client.rentHours,
    rentSum: roundRent(days * rate * count),
    basis: 'day',
  };
}
