import {
  comeToolsPriceWarning,
  comeToolsTariffDateMs,
  displayToolName,
  isSheetHeaderName,
  normalizeToolName,
  parseFormworkPanelMm,
  splitToolName,
} from "./comeToolsSheet.helpers";
import { formatZonedYmd, getZonedParts } from "src/common/appTime";

describe("comeToolsSheet helpers", () => {
  it("tariff date is the start of 1 Jan 2026 in Tashkent", () => {
    const ms = comeToolsTariffDateMs();
    expect(formatZonedYmd(ms)).toBe("2026-01-01");
    expect(getZonedParts(ms)?.hours).toBe(0);
    expect(getZonedParts(ms)?.minutes).toBe(0);
  });

  it("normalizes names and skips the repeated header", () => {
    expect(normalizeToolName("  Генератор   6 квт ")).toBe("генератор 6 квт");
    expect(displayToolName("  Генератор   6 квт ")).toBe("Генератор 6 квт");
    expect(isSheetHeaderName("Наименование Инвентаря")).toBe(true);
  });

  it("converts formwork centimeters to millimeters", () => {
    expect(parseFormworkPanelMm("опалубка 36х130")).toEqual({
      widthMm: 360,
      heightMm: 1300,
    });
    expect(parseFormworkPanelMm("Опалубка 100х300")).toEqual({
      widthMm: 1000,
      heightMm: 3000,
    });
    expect(parseFormworkPanelMm("Ригиль тейи 1,22")).toBeNull();
  });

  it("splits a trailing measurement into short name and size", () => {
    expect(splitToolName("Пушка пропан 40 квт")).toEqual({
      shortName: "Пушка пропан",
      size: "40 квт",
    });
    expect(splitToolName("Генератор 2,5 квт")).toEqual({
      shortName: "Генератор",
      size: "2,5 квт",
    });
    expect(splitToolName("Пушка 380 В фазный 9 квт")).toEqual({
      shortName: "Пушка 380 В фазный",
      size: "9 квт",
    });
    expect(splitToolName("опалубка 36х130")).toEqual({
      shortName: "опалубка",
      size: "36х130",
    });
    expect(splitToolName("Фанер 26х2,44")).toEqual({
      shortName: "Фанер",
      size: "26х2,44",
    });
    expect(splitToolName("Швонорез ф500")).toEqual({
      shortName: "Швонорез",
      size: "ф500",
    });
    expect(splitToolName("Вертолет ф 80")).toEqual({
      shortName: "Вертолет",
      size: "ф 80",
    });
    expect(splitToolName("Пика (Отбойник)")).toEqual({
      shortName: "Пика",
      size: "(Отбойник)",
    });
    expect(splitToolName("Мотокультиватор")).toEqual({
      shortName: "Мотокультиватор",
      size: "",
    });
    expect(splitToolName("Трамбовка кенгуру")).toEqual({
      shortName: "Трамбовка кенгуру",
      size: "",
    });
    expect(splitToolName("Генератор Саг")).toEqual({
      shortName: "Генератор Саг",
      size: "",
    });
  });

  it("flags tariffs that do not match the usual day/hour ratio", () => {
    expect(comeToolsPriceWarning("Утюг Маленький", 50000, 150000)).toContain(
      "часовой тариф",
    );
    expect(comeToolsPriceWarning("Канализация трос элект.", 1500000, 30000)).toContain(
      "суточный тариф",
    );
    expect(comeToolsPriceWarning("Генератор 6 квт", 300000, 50000)).toBeNull();
  });
});
