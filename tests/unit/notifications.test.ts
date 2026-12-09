import { describe, expect, it } from "vitest";
import { normalizeArkeselPhone } from "@/lib/notifications";

describe("normalizeArkeselPhone", () => {
  it("normalizes 10-digit Ghana domestic numbers starting with 0", () => {
    expect(normalizeArkeselPhone("0244556677")).toBe("233244556677");
    expect(normalizeArkeselPhone("024 455 6677", "Ghana")).toBe("233244556677");
  });

  it("normalizes 9-digit Ghana subscriber numbers without leading 0", () => {
    expect(normalizeArkeselPhone("244556677")).toBe("233244556677");
    expect(normalizeArkeselPhone("55 123 4567", "Ghana")).toBe("233551234567");
  });

  it("strips the Ghana trunk zero after 233 and handles 00233 prefixes", () => {
    expect(normalizeArkeselPhone("2330244556677")).toBe("233244556677");
    expect(normalizeArkeselPhone("+233 024-455-6677")).toBe("233244556677");
    expect(normalizeArkeselPhone("00233244556677")).toBe("233244556677");
  });

  it("normalizes international numbers with + or 00 prefixes", () => {
    expect(normalizeArkeselPhone("+44 7700 900123", "United Kingdom")).toBe(
      "447700900123"
    );
    expect(normalizeArkeselPhone("00447700900123", "United Kingdom")).toBe(
      "447700900123"
    );
  });

  it("rejects invalid, malformed, or ambiguous non-Ghana local numbers", () => {
    expect(normalizeArkeselPhone("")).toBeNull();
    expect(normalizeArkeselPhone("   ")).toBeNull();
    expect(normalizeArkeselPhone("abc1234567")).toBeNull();
    expect(normalizeArkeselPhone("12345")).toBeNull();
    expect(normalizeArkeselPhone("1234567890123456")).toBeNull();
    expect(normalizeArkeselPhone("07700900123", "United Kingdom")).toBeNull();
  });
});
