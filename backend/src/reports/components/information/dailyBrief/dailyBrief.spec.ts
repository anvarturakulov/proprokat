import { zonedDateTimeToMs } from "src/common/appTime";
import { billedRentUnits } from "./dailyBrief";

const at = (day: number, hours: number, minutes: number) =>
  zonedDateTimeToMs(2026, 12, day, hours, minutes, 0, 0);

describe("billedRentUnits", () => {
  it("uses calendar days for the daily basis", () => {
    expect(billedRentUnits("day", 8, at(1, 15, 0), at(1, 23, 0))).toBe(1);
    expect(billedRentUnits("day", 32, at(1, 15, 0), at(2, 23, 0))).toBe(2);
  });

  it("rounds hours for the hourly basis", () => {
    expect(billedRentUnits("hour", 2.4, at(1, 10, 0), at(1, 12, 24))).toBe(2);
    expect(billedRentUnits("hour", 2.5, at(1, 10, 0), at(1, 12, 30))).toBe(3);
  });
});
