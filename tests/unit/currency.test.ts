import { describe, expect, it } from "vitest";
import { convertFromGHS, formatGHS, formatMoney } from "@/lib/currency";

describe("convertFromGHS", () => {
  it("converts GHS to supported display currencies with integer rounding", () => {
    expect(convertFromGHS(1000, "GHS")).toBe(1000);
    expect(convertFromGHS(1000, "USD")).toBe(65);
    expect(convertFromGHS(1000, "GBP")).toBe(51);
    expect(convertFromGHS(1000, "EUR")).toBe(60);
  });

  it("handles zero and non-finite edge values safely", () => {
    expect(convertFromGHS(0, "GHS")).toBe(0);
    expect(convertFromGHS(0, "USD")).toBe(0);
    expect(convertFromGHS(Number.NaN, "GHS")).toBe(0);
    expect(convertFromGHS(Number.POSITIVE_INFINITY, "EUR")).toBe(0);
    expect(convertFromGHS(Number.NEGATIVE_INFINITY, "GBP")).toBe(0);
  });
});

describe("formatMoney", () => {
  it("formats currency symbols and comma separators accurately", () => {
    expect(formatMoney(1200, "GHS")).toBe("GHS 1,200");
    expect(formatMoney(1000, "USD")).toBe("$65");
    expect(formatMoney(1000, "GBP")).toBe("£51");
    expect(formatMoney(1000, "EUR")).toBe("€60");
  });

  it("defaults to GHS and safely formats zero and NaN", () => {
    expect(formatMoney(680)).toBe("GHS 680");
    expect(formatMoney(0, "GHS")).toBe("GHS 0");
    expect(formatMoney(Number.NaN, "USD")).toBe("$0");
  });
});

describe("formatGHS", () => {
  it("formats whole and fractional GHS amounts", () => {
    expect(formatGHS(680)).toBe("GHS 680");
    expect(formatGHS(1250.6)).toBe("GHS 1,251");
    expect(formatGHS(0)).toBe("GHS 0");
  });

  it("clamps non-finite numbers to GHS 0", () => {
    expect(formatGHS(Number.NaN)).toBe("GHS 0");
    expect(formatGHS(Number.POSITIVE_INFINITY)).toBe("GHS 0");
  });
});
