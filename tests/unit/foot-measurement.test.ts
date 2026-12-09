import { describe, expect, it } from "vitest";
import {
  calculateCmFromMarkers,
  computeFootSize,
} from "@/lib/foot-measurement";

describe("calculateCmFromMarkers", () => {
  it("computes foot length and width accurately from an A4 sheet in portrait orientation", () => {
    const result = calculateCmFromMarkers({
      refType: "a4",
      imageWidth: 1000,
      imageHeight: 2000,
      markers: {
        refTopY: 0.1,
        refBottomY: 0.9,
        toeY: 0.2,
        heelY: 0.88,
        footLeftX: 0.3,
        footRightX: 0.8,
      },
    });

    expect(result.lengthCm).toBe(25.2);
    expect(result.widthCm).toBe(9.3);
  });

  it("accounts for landscape image aspect ratios when computing width", () => {
    const result = calculateCmFromMarkers({
      refType: "a4",
      imageWidth: 2000,
      imageHeight: 1000,
      markers: {
        refTopY: 0.1,
        refBottomY: 0.9,
        toeY: 0.2,
        heelY: 0.88,
        footLeftX: 0.38,
        footRightX: 0.5,
      },
    });

    expect(result.lengthCm).toBe(25.2);
    expect(result.widthCm).toBe(8.9);
  });

  it("computes foot dimensions from a Ghana Card / ID card reference", () => {
    const result = calculateCmFromMarkers({
      refType: "card",
      imageWidth: 1000,
      imageHeight: 2000,
      markers: {
        refTopY: 0.5,
        refBottomY: 0.75,
        toeY: 0.15,
        heelY: 0.9,
        footLeftX: 0.2,
        footRightX: 0.78,
      },
    });

    expect(result.lengthCm).toBe(25.7);
    expect(result.widthCm).toBe(9.9);
  });
});

describe("computeFootSize", () => {
  it("maps EU 37 and EU 45 boundaries within stocked range", () => {
    const eu37 = computeFootSize({ lengthCm: 23.4, fitPreference: "standard" });
    expect(eu37.recommendedEu).toBe("37");
    expect(eu37.outOfRange).toBeNull();

    const eu45 = computeFootSize({ lengthCm: 28.6, fitPreference: "standard" });
    expect(eu45.recommendedEu).toBe("45");
    expect(eu45.outOfRange).toBeNull();
  });

  it("flags measurements below 23.0 cm and above 29.1 cm as outOfRange", () => {
    const below = computeFootSize({ lengthCm: 22.0 });
    expect(below.outOfRange).toBe("below");
    expect(below.recommendedEu).toBe("37");

    const above = computeFootSize({ lengthCm: 29.5 });
    expect(above.outOfRange).toBe("above");
    expect(above.recommendedEu).toBe("45");
  });

  it("applies snug, standard, and relaxed fit preferences", () => {
    const snug = computeFootSize({ lengthCm: 26.1, fitPreference: "snug" });
    const standard = computeFootSize({
      lengthCm: 26.1,
      fitPreference: "standard",
    });
    const relaxed = computeFootSize({
      lengthCm: 26.1,
      fitPreference: "relaxed",
    });

    expect(snug.recommendedEu).toBe("41");
    expect(standard.recommendedEu).toBe("41");
    expect(relaxed.recommendedEu).toBe("42");
  });

  it("applies wide-foot allowance only when width measurement is enabled and fit is not snug", () => {
    const wideStandard = computeFootSize({
      lengthCm: 26.1,
      widthCm: 11.0,
      fitPreference: "standard",
      useWidthMeasurement: true,
    });
    expect(wideStandard.widthClass).toBe("Wide");
    expect(wideStandard.recommendedEu).toBe("42");

    const widthDisabled = computeFootSize({
      lengthCm: 26.1,
      widthCm: 11.0,
      fitPreference: "standard",
      useWidthMeasurement: false,
    });
    expect(widthDisabled.widthClass).toBe("Standard");
    expect(widthDisabled.recommendedEu).toBe("41");

    const wideSnug = computeFootSize({
      lengthCm: 26.1,
      widthCm: 11.0,
      fitPreference: "snug",
      useWidthMeasurement: true,
    });
    expect(wideSnug.widthClass).toBe("Wide");
    expect(wideSnug.recommendedEu).toBe("41");
  });
});
