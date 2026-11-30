import {
  formatAttendanceSalaryComment,
  getZonedDayBounds,
  getZonedMonthBounds,
  hoursFromMinutes,
  salaryByHours,
} from "./workHours";
import { zonedDateTimeToMs } from "src/common/appTime";

describe("workHours", () => {
  it("counts hours inside the same day without lunch", () => {
    expect(hoursFromMinutes(8 * 60, 17 * 60 + 30)).toBe(8.5);
    expect(hoursFromMinutes(8 * 60, 13 * 60)).toBe(4);
    expect(hoursFromMinutes(14 * 60, 18 * 60)).toBe(4);
    expect(hoursFromMinutes(12 * 60 + 30, 13 * 60 + 30)).toBe(0.5);
    expect(hoursFromMinutes(12 * 60, 13 * 60)).toBe(0);
  });

  it("rejects departure that is not later the same day", () => {
    expect(hoursFromMinutes(18 * 60, 8 * 60)).toBeNull();
    expect(hoursFromMinutes(8 * 60, 8 * 60)).toBeNull();
  });

  it("pays proportionally, including hours above the norm", () => {
    expect(salaryByHours(5_000_000, 152, 168)).toBe(4_523_810);
    expect(salaryByHours(5_000_000, 176, 168)).toBe(5_238_095);
  });

  it("writes a short daily payroll comment", () => {
    expect(formatAttendanceSalaryComment(8 * 60, 17 * 60 + 30, 8.5)).toMatch(
      /^Келди 08:00, кетди 17:30, 8[,.]5 соат$/,
    );
  });

  it("uses the Tashkent calendar day and month", () => {
    const morning = zonedDateTimeToMs(2026, 11, 8, 9, 15, 0, 0);
    const day = getZonedDayBounds(morning);
    expect(day.dayStart).toBe(zonedDateTimeToMs(2026, 11, 8, 0, 0, 0, 0));
    expect(day.dayEnd).toBe(zonedDateTimeToMs(2026, 11, 8, 23, 59, 59, 999));

    const month = getZonedMonthBounds(morning);
    expect(month.monthStart).toBe(zonedDateTimeToMs(2026, 11, 1, 0, 0, 0, 0));
    expect(month.monthEnd).toBe(
      zonedDateTimeToMs(2026, 12, 1, 0, 0, 0, 0) - 1,
    );
  });
});
