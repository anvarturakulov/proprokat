import { zonedDateTimeToMs } from "src/common/appTime";
import {
  billableRentDays,
  calcClientToolRent,
  calcPartnerToolRent,
} from "./clientRentCalc";

const at = (day: number, hours: number, minutes: number) =>
  zonedDateTimeToMs(2026, 12, day, hours, minutes, 0, 0);

describe("billableRentDays", () => {
  it("counts 16:49 to next day 16:59 as 2 whole days", () => {
    expect(billableRentDays(at(1, 16, 49), at(2, 16, 59))).toBe(2);
  });

  it("counts a return at 12:01 the next day as 2 days", () => {
    expect(billableRentDays(at(1, 17, 0), at(2, 12, 1))).toBe(2);
  });

  it("keeps 1 day when the next day return is before noon", () => {
    expect(billableRentDays(at(1, 17, 0), at(2, 11, 59))).toBe(1);
  });

  it("includes the return day from 12:00 exactly", () => {
    expect(billableRentDays(at(1, 17, 0), at(2, 12, 0))).toBe(2);
  });

  it("counts 3 days when the third calendar day reaches noon", () => {
    expect(billableRentDays(at(1, 8, 0), at(3, 12, 0))).toBe(3);
  });

  it("counts 2 days when the third calendar day is still before noon", () => {
    expect(billableRentDays(at(1, 8, 0), at(3, 11, 0))).toBe(2);
  });

  it("is 1 day on the same calendar day", () => {
    expect(billableRentDays(at(1, 17, 0), at(1, 23, 0))).toBe(1);
  });
});

describe("calcClientToolRent daily", () => {
  it("charges 2 whole days and does not add the extra 10 minutes", () => {
    const settlement = at(1, 16, 49);
    const ret = at(2, 16, 59);
    const rent = calcClientToolRent({
      rawHours: (ret - settlement) / 3_600_000,
      count: 1,
      hourlyTariff: 0,
      dailyTariff: 100,
      tariffIsDaily: true,
      settlementDate: settlement,
      returnDateTime: ret,
    });
    expect(rent.basis).toBe("day");
    expect(rent.rentSum).toBe(200);
    expect(rent.rentHours).toBe(24.17);
  });

  it("bills 24 whole hours for 24:10 and keeps the actual 24.17 on the row", () => {
    const settlement = at(1, 16, 49);
    const ret = at(2, 16, 59);
    const rent = calcClientToolRent({
      rawHours: (ret - settlement) / 3_600_000,
      count: 1,
      hourlyTariff: 1,
      dailyTariff: 1000,
      toolCategory: "ELECTRIC",
      tariffIsDaily: true,
      settlementDate: settlement,
      returnDateTime: ret,
    });
    expect(rent.basis).toBe("hour");
    expect(rent.rentHours).toBe(24.17);
    expect(rent.rentSum).toBe(24);
  });

  it("rounds 2:29 down to 2 billed hours and 2:30 up to 3", () => {
    const twoHours = (minutes: number) =>
      calcClientToolRent({
        rawHours: 2 + minutes / 60,
        count: 1,
        hourlyTariff: 10,
        dailyTariff: 1000,
        toolCategory: "ELECTRIC",
        tariffIsDaily: true,
      });
    expect(twoHours(29).rentSum).toBe(20);
    expect(twoHours(30).rentSum).toBe(30);
    expect(twoHours(59).rentSum).toBe(30);
  });

  it("charges the partner once per calendar day, not 24 times the rate", () => {
    const settlement = at(1, 8, 0);
    const ret = at(1, 18, 0);
    const rent = calcPartnerToolRent({
      rawHours: (ret - settlement) / 3_600_000,
      count: 2,
      partnerHourlyTariff: 100,
      hourlyTariff: 0,
      dailyTariff: 50_000,
      settlementDate: settlement,
      returnDateTime: ret,
    });
    expect(rent.basis).toBe("day");
    expect(rent.rentSum).toBe(200);
  });

  it("charges the partner two days when the return is after noon", () => {
    const settlement = at(1, 17, 0);
    const ret = at(2, 16, 59);
    const rent = calcPartnerToolRent({
      rawHours: (ret - settlement) / 3_600_000,
      count: 1,
      partnerHourlyTariff: 10_000,
      hourlyTariff: 0,
      dailyTariff: 80_000,
      settlementDate: settlement,
      returnDateTime: ret,
    });
    expect(rent.basis).toBe("day");
    expect(rent.rentSum).toBe(20_000);
  });

  it("uses the client's hour basis for an electric partner line", () => {
    const rent = calcPartnerToolRent({
      rawHours: 5,
      count: 1,
      partnerHourlyTariff: 100,
      hourlyTariff: 10,
      dailyTariff: 10_000,
      toolCategory: "ELECTRIC",
    });
    expect(rent.basis).toBe("hour");
    expect(rent.rentSum).toBe(500);
  });

  it("uses the client's day basis for an electric partner line", () => {
    const rent = calcPartnerToolRent({
      rawHours: 20,
      count: 1,
      partnerHourlyTariff: 100,
      hourlyTariff: 1_000,
      dailyTariff: 100,
      toolCategory: "ELECTRIC",
    });
    expect(rent.basis).toBe("day");
    expect(rent.rentSum).toBe(100);
  });

  it("falls back to hours/24 when dates are missing", () => {
    const rent = calcClientToolRent({
      rawHours: 48,
      count: 1,
      hourlyTariff: 0,
      dailyTariff: 100,
      tariffIsDaily: true,
    });
    expect(rent.rentSum).toBe(200);
  });
});
