import { BadRequestException } from "@nestjs/common";
import { DocumentType } from "src/interfaces/document.interface";
import { getZonedParts, zonedDateTimeToMs } from "src/common/appTime";
import { UpdateCreateDocumentDto } from "../dto/updateCreateDocument.dto";

export const OKLAD_VALUE_NAME = "oklad";
export const HOUR_NORM_VALUE_NAME = "hourNorm";

const MINUTES_IN_DAY = 24 * 60;
const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60;

export const roundMoney = (value: number): number =>
  Math.round(value * 100) / 100;

export const roundSalary = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
};

export const roundHours = (value: number): number =>
  Math.round(value * 100) / 100;

function lunchOverlapMinutes(start: number, end: number): number {
  return Math.max(0, Math.min(end, LUNCH_END) - Math.max(start, LUNCH_START));
}

/** Минуты от полуночи. null, если интервал не в тот же день или время вне суток. Обед 12:00–13:00 не входит. */
export function hoursFromMinutes(
  arrival: number,
  departure: number,
): number | null {
  if (!Number.isFinite(arrival) || !Number.isFinite(departure)) return null;
  const start = Math.trunc(arrival);
  const end = Math.trunc(departure);
  if (
    start < 0 ||
    start >= MINUTES_IN_DAY ||
    end < 0 ||
    end >= MINUTES_IN_DAY ||
    end <= start
  ) {
    return null;
  }
  const worked = end - start - lunchOverlapMinutes(start, end);
  return roundHours(worked / 60);
}

export function salaryByHours(
  oklad: number,
  hours: number,
  norm: number,
): number {
  if (!(norm > 0) || !(hours >= 0) || !Number.isFinite(oklad)) return 0;
  return roundSalary((oklad * hours) / norm);
}

export function getZonedDayBounds(ms: number): {
  dayStart: number;
  dayEnd: number;
} {
  const parts = getZonedParts(ms);
  if (!parts) {
    throw new BadRequestException("Сана нотўғри");
  }
  const dayStart = zonedDateTimeToMs(
    parts.year,
    parts.month,
    parts.day,
    0,
    0,
    0,
    0,
  );
  const dayEnd = zonedDateTimeToMs(
    parts.year,
    parts.month,
    parts.day,
    23,
    59,
    59,
    999,
  );
  return { dayStart, dayEnd };
}

export function getZonedMonthBounds(ms: number): {
  monthStart: number;
  monthEnd: number;
} {
  const parts = getZonedParts(ms);
  if (!parts) {
    throw new BadRequestException("Сана нотўғри");
  }
  const monthStart = zonedDateTimeToMs(parts.year, parts.month, 1, 0, 0, 0, 0);
  const nextMonth = parts.month === 12 ? 1 : parts.month + 1;
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year;
  const monthEnd =
    zonedDateTimeToMs(nextYear, nextMonth, 1, 0, 0, 0, 0) - 1;
  return { monthStart, monthEnd };
}

export function isHoursDocumentType(
  documentType?: DocumentType | string | null,
): boolean {
  return documentType === DocumentType.WorkAttendance;
}

type HoursLine = {
  analiticId?: number | null;
  count?: number | null;
  price?: number | null;
  total?: number | null;
  hourNorm?: number | null;
  arrivalMinutes?: number | null;
  departureMinutes?: number | null;
};

const workerLines = <T extends HoursLine>(items: T[] | null | undefined): T[] =>
  (items || []).filter((line) => Number(line.analiticId) > 0);

export const prepareWorkAttendanceDto = (
  dto: UpdateCreateDocumentDto,
): void => {
  if (dto.documentType !== DocumentType.WorkAttendance) return;
  const departmentId = Number(dto.docValues?.receiverId) || 0;
  if (!departmentId) {
    throw new BadRequestException("Харажатни олувчи булимни танланг");
  }
  const lines = workerLines(dto.docTableItems);
  const seen = new Set<number>();
  const prepared = lines.map((line, index) => {
    const workerId = Number(line.analiticId);
    if (seen.has(workerId)) {
      throw new BadRequestException(`${index + 1}-қатор: ходим такрорланган`);
    }
    seen.add(workerId);
    const arrival = Number(line.arrivalMinutes);
    const departure = Number(line.departureMinutes);
    const hours = hoursFromMinutes(arrival, departure);
    if (hours == null || !(hours > 0)) {
      throw new BadRequestException(
        `${index + 1}-қатор: кетиш вақти келишдан кейин бўлиши керак. 12:00–13:00 ҳисобга олинмайди`,
      );
    }
    return {
      ...line,
      analiticId: workerId,
      arrivalMinutes: Math.trunc(arrival),
      departureMinutes: Math.trunc(departure),
      count: hours,
      balance: 0,
      costPrice: 0,
      costTotal: 0,
    };
  });
  if (!prepared.length) {
    throw new BadRequestException("Камида битта ходим қўшинг");
  }
  const hoursSum = roundHours(
    prepared.reduce((sum, line) => sum + Number(line.count), 0),
  );
  dto.docValues = {
    ...(dto.docValues || {}),
    receiverId: departmentId,
    analiticId: undefined,
    count: hoursSum,
    usd: 0,
  } as UpdateCreateDocumentDto["docValues"];
  dto.docTableItems = prepared as UpdateCreateDocumentDto["docTableItems"];
};

const formatHours = (value: number): string =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);

export function formatMinutesClock(minutes?: number | null): string {
  if (minutes == null || !Number.isFinite(Number(minutes))) return "—";
  const value = Math.trunc(Number(minutes));
  const hours = Math.floor(value / 60);
  const mins = ((value % 60) + 60) % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function formatAttendanceSalaryComment(
  arrivalMinutes?: number | null,
  departureMinutes?: number | null,
  hours?: number | null,
): string {
  const hoursText = formatHours(roundHours(Number(hours) || 0));
  return `Келди ${formatMinutesClock(arrivalMinutes)}, кетди ${formatMinutesClock(departureMinutes)}, ${hoursText} соат`;
}
