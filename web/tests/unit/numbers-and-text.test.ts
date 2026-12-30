import { describe, expect, it } from "vitest";

import { formatCalendarDate, formatMoney, formatNumber, todayInKitchen } from "@/domain/format";
import { parseNumber } from "@/domain/numbers";
import { normalizeText, slugify } from "@/domain/text";

describe("parseNumber", () => {
  it.each([
    ["2", 2],
    ["1,200", 1200],
    ["3/4", 0.75],
    ["1 1/2", 1.5],
    ["$4.50", 4.5],
    ["28%", 28],
  ])("reads %s", (text, expected) => {
    expect(parseNumber(text)).toBe(expected);
  });

  it.each(["", "  ", "abc", "1/0", null, undefined])("gives null for %s", (text) => {
    expect(parseNumber(text)).toBeNull();
  });
});

describe("normalizeText", () => {
  it("makes spelling variants match", () => {
    expect(normalizeText("Jalapeños")).toBe("jalapeno");
    expect(normalizeText("Russet Potatoes")).toBe("russet potato");
    expect(normalizeText("fillets")).toBe("filet");
  });
});

describe("formatting", () => {
  it("shows more decimals only for prices under a cent", () => {
    expect(formatMoney(1.5)).toBe("$1.50");
    expect(formatMoney(0.0042)).toBe("$0.0042");
    expect(formatMoney(null)).toBe("No price");
  });

  it("drops trailing zeros from amounts", () => {
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(3)).toBe("3");
    expect(formatNumber(0.3333)).toBe("0.333");
  });

  it("never shifts a calendar date to another day", () => {
    expect(formatCalendarDate("2026-12-30")).toBe("December 30, 2026");
  });

  it("uses the kitchen's day, not the server's", () => {
    const justAfterMidnightUtc = new Date("2026-12-31T02:00:00Z");
    expect(todayInKitchen(justAfterMidnightUtc)).toBe("2026-12-30");
  });

  it("makes safe ids", () => {
    expect(slugify("Crème brûlée, 6 oz")).toBe("creme-brulee-6-oz");
  });
});
