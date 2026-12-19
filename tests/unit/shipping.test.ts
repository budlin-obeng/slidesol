import { describe, expect, it } from "vitest";
import { calculateShipping, canonicalizeGhanaRegion } from "@/lib/shipping";

describe("canonicalizeGhanaRegion", () => {
  it("normalizes valid Ghana region names regardless of case or whitespace", () => {
    expect(canonicalizeGhanaRegion("Greater Accra")).toBe("Greater Accra");
    expect(canonicalizeGhanaRegion("  greater accra  ")).toBe("Greater Accra");
    expect(canonicalizeGhanaRegion("ASHANTI")).toBe("Ashanti");
    expect(canonicalizeGhanaRegion("bono east")).toBe("Bono East");
  });

  it("returns null for empty or unknown regions", () => {
    expect(canonicalizeGhanaRegion("")).toBeNull();
    expect(canonicalizeGhanaRegion("   ")).toBeNull();
    expect(canonicalizeGhanaRegion("Lagos")).toBeNull();
  });
});

describe("calculateShipping", () => {
  it("quotes GHS 40 via Speedaf for Greater Accra", () => {
    const quote = calculateShipping({
      country: "Ghana",
      region: "greater accra",
      deliveryMethod: "delivery",
    });

    expect(quote.courier).toBe("Speedaf");
    expect(quote.deliveryMethod).toBe("delivery");
    expect(quote.feeGHS).toBe(40);
    expect(quote.zoneLabel).toBe("Speedaf · Greater Accra");
    expect(quote.customsNotice).toBeUndefined();
  });

  it("quotes GHS 50 via Speedaf for Ashanti", () => {
    const quote = calculateShipping({
      country: "Ghana",
      region: "Ashanti",
    });

    expect(quote.courier).toBe("Speedaf");
    expect(quote.feeGHS).toBe(50);
    expect(quote.zoneLabel).toBe("Speedaf · Kumasi / Ashanti");
  });

  it("quotes GHS 70 via Speedaf for other Ghana regions", () => {
    const northern = calculateShipping({
      country: "Ghana",
      region: "Northern",
    });
    expect(northern.courier).toBe("Speedaf");
    expect(northern.feeGHS).toBe(70);
    expect(northern.zoneLabel).toBe("Speedaf · Northern");

    const fallback = calculateShipping({
      country: "Ghana",
      region: "",
    });
    expect(fallback.feeGHS).toBe(70);
    expect(fallback.zoneLabel).toBe("Speedaf · Other Ghana Regions");
  });

  it("quotes GHS 0 for Ghana in-store pickup with default or chosen store", () => {
    const defaultPickup = calculateShipping({
      country: "Ghana",
      deliveryMethod: "pickup",
    });
    expect(defaultPickup.feeGHS).toBe(0);
    expect(defaultPickup.deliveryMethod).toBe("pickup");
    expect(defaultPickup.pickupStore).toBe("SLIDESOL Accra");
    expect(defaultPickup.zoneLabel).toBe("In-Store Pickup · SLIDESOL Accra");

    const customPickup = calculateShipping({
      country: "Ghana",
      deliveryMethod: "pickup",
      pickupStore: "SLIDESOL Kumasi",
    });
    expect(customPickup.feeGHS).toBe(0);
    expect(customPickup.pickupStore).toBe("SLIDESOL Kumasi");
    expect(customPickup.zoneLabel).toBe("In-Store Pickup · SLIDESOL Kumasi");
  });

  it("quotes international DHL Express zones with customs notices", () => {
    const westAfrica = calculateShipping({ country: "Nigeria" });
    expect(westAfrica.courier).toBe("DHL");
    expect(westAfrica.feeGHS).toBe(350);
    expect(westAfrica.zoneLabel).toBe("DHL Express · West Africa");
    expect(westAfrica.customsNotice).toContain("DHL Express");

    const ukEurope = calculateShipping({ country: "United Kingdom" });
    expect(ukEurope.courier).toBe("DHL");
    expect(ukEurope.feeGHS).toBe(550);
    expect(ukEurope.zoneLabel).toBe("DHL Express · UK & Europe");
    expect(ukEurope.customsNotice).toBeTruthy();

    const northAmerica = calculateShipping({ country: "United States" });
    expect(northAmerica.courier).toBe("DHL");
    expect(northAmerica.feeGHS).toBe(650);
    expect(northAmerica.zoneLabel).toBe("DHL Express · North America");
    expect(northAmerica.customsNotice).toBeTruthy();

    const worldwide = calculateShipping({ country: "Australia" });
    expect(worldwide.courier).toBe("DHL");
    expect(worldwide.feeGHS).toBe(750);
    expect(worldwide.zoneLabel).toBe("DHL Express · Worldwide");
    expect(worldwide.customsNotice).toBeTruthy();
  });
});
