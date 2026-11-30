import { DocTableItem } from '@/app/interfaces/document.interface';

const LUNCH_START = 12 * 60;
const LUNCH_END = 13 * 60;

export const hoursFromMinutes = (
  arrival?: number | null,
  departure?: number | null,
): number => {
  if (arrival == null || departure == null) return 0;
  const start = Math.trunc(Number(arrival));
  const end = Math.trunc(Number(departure));
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  if (start < 0 || end >= 24 * 60) return 0;
  const lunch = Math.max(0, Math.min(end, LUNCH_END) - Math.max(start, LUNCH_START));
  return Math.round(((end - start - lunch) / 60) * 100) / 100;
};

export const roundSalary = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
};

export const formatGroupedAmount = (value: number, integer = false): string => {
  const shown = integer ? roundSalary(value) : Number(value) || 0;
  if (!Number.isFinite(shown)) return '0';
  return new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: integer ? 0 : 2,
    minimumFractionDigits: 0,
  }).format(shown);
};

export const salaryByHours = (oklad: number, hours: number, norm: number): number => {
  if (!(norm > 0) || !(hours >= 0) || !Number.isFinite(oklad)) return 0;
  return roundSalary((oklad * hours) / norm);
};

export const minutesToTime = (minutes?: number | null): string => {
  if (minutes == null || !Number.isFinite(Number(minutes)) || Number(minutes) < 0) return '';
  const value = Math.trunc(Number(minutes));
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
};

export const timeToMinutes = (value: string): number | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours > 23 || mins > 59) return null;
  return hours * 60 + mins;
};

export const filledWorkerLines = (items: DocTableItem[] | undefined): DocTableItem[] =>
  (items || []).filter((line) => Number(line.analiticId) > 0);
