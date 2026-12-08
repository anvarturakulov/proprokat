import { Schet } from "src/interfaces/report.interface";
import { TypeReference, TypeTMZ } from "src/interfaces/reference.interface";
import { Reference } from "src/references/reference.model";
import { ReferencesService } from "src/references/references.service";
import { Settings } from "src/settings/settings.model";
import { SettingsService } from "src/settings/settings.service";
import { StocksService } from "src/stocks/stocks.service";

const OS_AMORTIZATION_CHARGE_KEY = "osAmortizationChargeId";

export interface OsAmortizationPreviewLine {
  analiticId: number;
  balance: number;
  costPrice: number;
  price: number;
  total: number;
  count: number;
}

/**
 * Кредит 02 хранится отрицательным остатком.
 * Накопленная амортизация для отчётов и проводок — положительная сумма.
 * Дебетовый остаток амортизацией не считается.
 */
export function accumulatedDepreciationFromRemain(signedRemain: number): number {
  const value = Number(signedRemain);
  if (!Number.isFinite(value) || value >= 0) return 0;
  return -value;
}

function parsePositiveId(raw: unknown): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.trunc(raw);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.trunc(parsed);
  }
  return 0;
}

function formatSettingValue(raw: unknown): string {
  if (raw == null) return "пусто";
  if (typeof raw === "string") {
    return raw.trim() === "" ? "пусто" : raw.trim();
  }
  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw);
    } catch {
      return String(raw);
    }
  }
  return String(raw);
}

function describeChargeSetting(setting: Settings): string {
  const org =
    setting.enterpriseId == null
      ? "глобальная"
      : `предприятие ${setting.enterpriseId}`;
  return `${org}: «${formatSettingValue(setting.value)}»`;
}

async function chargeIdFromSetting(
  settingsService: SettingsService,
  setting: Settings,
  docDateMs?: number,
): Promise<number> {
  const fromValue = parsePositiveId(setting.value);
  if (fromValue > 0) return fromValue;
  if (
    !setting.isPereodic ||
    docDateMs == null ||
    !Number.isFinite(docDateMs)
  ) {
    return 0;
  }
  const periodic = await settingsService.getSettingPereodicValueForDate(
    setting.id,
    docDateMs,
    setting.enterpriseId ?? null,
  );
  return parsePositiveId(periodic);
}

export async function resolveOsAmortizationChargeId(
  settingsService: SettingsService,
  enterpriseId: number,
  docDateMs?: number,
): Promise<number> {
  const rows = await settingsService.getSettingsForKey(
    OS_AMORTIZATION_CHARGE_KEY,
    enterpriseId,
  );
  const enterpriseRows = rows.filter(
    (row) => Number(row.enterpriseId) === Number(enterpriseId),
  );
  const globalRows = rows.filter((row) => row.enterpriseId == null);

  for (const setting of [...enterpriseRows, ...globalRows]) {
    const id = await chargeIdFromSetting(
      settingsService,
      setting,
      docDateMs,
    );
    if (id > 0) return id;
  }

  if (rows.length === 0) {
    throw new Error(
      `Для предприятия ${enterpriseId} настройка ${OS_AMORTIZATION_CHARGE_KEY} не найдена`,
    );
  }

  const saved = [...enterpriseRows, ...globalRows]
    .map(describeChargeSetting)
    .join("; ");
  throw new Error(
    `Настройка ${OS_AMORTIZATION_CHARGE_KEY} найдена, но значение не является id статьи затрат (${saved})`,
  );
}

export async function resolveOsAmortizationCommonStorageId(
  senderId: number,
  enterpriseId: number,
  referencesService: ReferencesService,
  settingsService: SettingsService,
): Promise<number> {
  const fromSetting = await settingsService.getSetting(
    "osAmortizationCommonStorageId",
    enterpriseId,
  );
  if (fromSetting != null) {
    return Number(fromSetting);
  }

  const common =
    await referencesService.findCommonStorageByEnterpriseId(enterpriseId);
  if (common?.id) {
    return common.id;
  }

  return senderId;
}

export function getMonthBoundsFromDocDate(docDateMs: number): {
  monthStart: number;
  monthEnd: number;
} {
  const d = new Date(docDateMs);
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const monthEnd = new Date(
    d.getFullYear(),
    d.getMonth() + 1,
    0,
    23,
    59,
    59,
    999,
  ).getTime();
  return { monthStart, monthEnd };
}

export async function getStockSumAtDate(
  stocksService: StocksService,
  schet: Schet,
  storageId: number,
  osId: number,
  dateMs: number,
  enterpriseId?: number | null,
): Promise<number> {
  if (enterpriseId == null) {
    return 0;
  }
  const stock = await stocksService.getStockByDate(
    schet,
    storageId,
    osId,
    dateMs,
    undefined,
    enterpriseId,
  );
  return Number(stock?.remainTotal ?? 0);
}

export async function buildOsAmortizationPreviewLines(
  storageId: number,
  docDateMs: number,
  enterpriseId: number,
  referencesService: ReferencesService,
  stocksService: StocksService,
): Promise<OsAmortizationPreviewLine[]> {
  const { monthStart } = getMonthBoundsFromDocDate(docDateMs);
  const allRefs = await referencesService.getReferencesForReport(enterpriseId);
  const osItems = (allRefs as Reference[]).filter(
    (r) =>
      r.typeReference === TypeReference.TMZ &&
      r.refValues?.typeTMZ === TypeTMZ.OS &&
      !r.isFolder &&
      !r.refValues?.markToDeleted,
  );

  const lines: OsAmortizationPreviewLine[] = [];

  for (const os of osItems) {
    const coef = Number(os.refValues?.amortizationCoefficient ?? 0);
    if (coef <= 0) continue;

    const startDateRaw = os.refValues?.amortizationStartDate;
    if (startDateRaw) {
      const startMs = new Date(startDateRaw).getTime();
      if (startMs > docDateMs) continue;
    }

    const grossStart = await getStockSumAtDate(
      stocksService,
      Schet.S01,
      storageId,
      os.id,
      monthStart,
      enterpriseId,
    );
    if (grossStart <= 0) continue;

    const accumSigned = await getStockSumAtDate(
      stocksService,
      Schet.S02,
      storageId,
      os.id,
      monthStart,
      enterpriseId,
    );
    const accumStart = accumulatedDepreciationFromRemain(accumSigned);

    const residualStart = Math.max(0, grossStart - accumStart);
    if (residualStart <= 0) continue;

    const monthly = Math.round((grossStart * coef) / 100 / 12);
    const total = Math.min(monthly, residualStart);
    if (total <= 0) continue;

    lines.push({
      analiticId: os.id,
      balance: grossStart,
      costPrice: accumStart,
      price: coef,
      total,
      count: 1,
    });
  }

  return lines;
}

export async function getOsAccumulatedDepreciationAtDate(
  stocksService: StocksService,
  storageId: number,
  osId: number,
  dateMs: number,
  enterpriseId?: number | null,
): Promise<number> {
  const signed = await getStockSumAtDate(
    stocksService,
    Schet.S02,
    storageId,
    osId,
    dateMs,
    enterpriseId,
  );
  return accumulatedDepreciationFromRemain(signed);
}
