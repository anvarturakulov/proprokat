import { DocTableItem } from '@/app/interfaces/document.interface';

export const filterPayrollLines = (
  items: DocTableItem[] | undefined,
): DocTableItem[] =>
  (items || []).filter(
    (item) => Number(item.analiticId) > 0 && Number(item.total) > 0,
  );

export const payrollLinesTotal = (items: DocTableItem[] | undefined): number =>
  Math.round(
    filterPayrollLines(items).reduce((sum, line) => sum + Number(line.total || 0), 0) * 100,
  ) / 100;

export const payrollLineError = (
  items: DocTableItem[] | undefined,
): string | null => {
  const lines = items || [];
  const seen = new Set<number>();
  let filled = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const workerId = Number(lines[index].analiticId) || 0;
    const total = Number(lines[index].total) || 0;
    if (workerId <= 0 && total <= 0) continue;
    filled += 1;
    const place = index + 1;
    if (workerId <= 0) return `${place}-қатор: ходимни танланг`;
    if (total <= 0) return `${place}-қатор: суммани киритинг`;
    if (seen.has(workerId)) return `${place}-қатор: ходим такрорланган`;
    seen.add(workerId);
  }
  if (!filled) return 'Ведомостга камида битта ходим қўшинг';
  return null;
};
