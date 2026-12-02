import { zonedDateTimeToMs } from "src/common/appTime";

/** 01.01.2026 00:00 Asia/Tashkent — тарифы «с начала года». */
export function comeToolsTariffDateMs(): number {
  return zonedDateTimeToMs(2026, 1, 1, 0, 0, 0, 0);
}

export function normalizeToolName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function displayToolName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function isSheetHeaderName(name: string): boolean {
  return normalizeToolName(name) === "наименование инвентаря";
}

export interface ToolNameParts {
  shortName: string;
  size: string;
}

const SIZE_UNITS =
  "квт|кв|кг|л|см|мм|метров|метровая|метр|тонны|тонн|м";

/**
 * Последнее измерение в конце строки — размер, всё перед ним — краткое имя.
 * «Пушка пропан 40 квт» → «Пушка пропан» + «40 квт».
 */
const TRAILING_SIZE = new RegExp(
  `^(.*?)\\s+((?:[фФ]\\s*)?\\d+(?:[.,]\\d+)?(?:\\s*[xхХ×]\\s*\\d+(?:[.,]\\d+)?)?(?:\\s*(?:${SIZE_UNITS}))?)\\s*$`,
  "i",
);

const TRAILING_PARENS = /^(.*?)\s+(\([^)]+\))\s*$/;

export function splitToolName(raw: string): ToolNameParts {
  const name = displayToolName(raw);
  if (!name) return { shortName: "", size: "" };

  const paren = name.match(TRAILING_PARENS);
  if (paren?.[1]?.trim()) {
    return { shortName: paren[1].trim(), size: paren[2].trim() };
  }

  const sizeMatch = name.match(TRAILING_SIZE);
  if (sizeMatch?.[1]?.trim()) {
    return { shortName: sizeMatch[1].trim(), size: sizeMatch[2].trim() };
  }

  return { shortName: name, size: "" };
}

/**
 * «опалубка 36х130» — ширина и высота в сантиметрах.
 * В карточке щита размеры хранятся в миллиметрах.
 */
export function parseFormworkPanelMm(
  name: string,
): { widthMm: number; heightMm: number } | null {
  const match = displayToolName(name).match(
    /^опалубка\s+(\d+(?:[.,]\d+)?)\s*[xх×]\s*(\d+(?:[.,]\d+)?)/i,
  );
  if (!match) return null;
  const widthCm = Number(match[1].replace(",", "."));
  const heightCm = Number(match[2].replace(",", "."));
  if (!Number.isFinite(widthCm) || !Number.isFinite(heightCm)) return null;
  if (widthCm <= 0 || heightCm <= 0) return null;
  return { widthMm: widthCm * 10, heightMm: heightCm * 10 };
}

export function comeToolsPriceWarning(
  name: string,
  daily: number,
  hourly: number,
): string | null {
  if (!(daily > 0) || !(hourly > 0)) return null;
  if (hourly > daily) {
    return `${name}: часовой тариф ${hourly} больше суточного ${daily}`;
  }
  if (daily / hourly > 20) {
    return `${name}: суточный тариф ${daily} при часовом ${hourly}`;
  }
  return null;
}
