import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { scoreOrderFraud } from "@/lib/fraud";
import {
  createSpeedafWaybill,
  fetchSpeedafTracking,
  mapSpeedafStatusToStage,
  type WaybillOrderInput,
} from "@/lib/couriers/speedaf";
import {
  createDhlWaybill,
  fetchDhlTracking,
  mapDhlStatusToStage,
} from "@/lib/couriers/dhl";

const COURIER_ENV_KEYS = [
  "SPEEDAF_API_KEY",
  "SPEEDAF_CUSTOMER_CODE",
  "SPEEDAF_API_URL",
  "DHL_API_KEY",
  "DHL_API_SECRET",
  "DHL_ACCOUNT_NUMBER",
  "DHL_API_URL",
] as const;

const sampleGhanaOrder: WaybillOrderInput = {
  orderNumber: "SS-2026-1001",
  customer: {
    fullName: "Ama Mensah",
    email: "ama@example.com",
    phone: "+233240000001",
  },
  shippingAddress: {
    country: "Ghana",
    region: "Greater Accra",
    city: "Accra",
    landmarkOrGps: "GA-184-2201, Osu Oxford Street",
  },
  items: [
    {
      productCode: "SS-001",
      name: "Osu Leather Slide",
      color: "Espresso",
      size: "42",
      quantity: 1,
      unitPriceGHS: 420,
    },
  ],
  pricing: {
    totalGHS: 460,
  },
};

const sampleInternationalOrder: WaybillOrderInput = {
  orderNumber: "SS-2026-1002",
  customer: {
    fullName: "Kofi Boateng",
    email: "kofi@example.com",
    phone: "+447700900123",
  },
  shippingAddress: {
    country: "United Kingdom",
    city: "London",
    streetAddress: "24 Kensington High Street",
    postalCode: "W8 4PT",
  },
  items: [
    {
      productCode: "SS-002",
      name: "Cantonments Mule",
      color: "Cognac",
      size: "43",
      quantity: 2,
      unitPriceGHS: 680,
    },
  ],
  pricing: {
    totalGHS: 1910,
  },
};

describe("scoreOrderFraud", () => {
  it("scores a standard domestic Ghana order as low risk", () => {
    const result = scoreOrderFraud({
      totalGHS: 460,
      totalPairs: 1,
      isFirstTimeCustomer: true,
      isInternationalDhl: false,
      recentFailedOrders: 0,
    });

    expect(result.score).toBe(0);
    expect(result.level).toBe("low");
    expect(result.reasons).toEqual([]);
  });

  it("scores a medium-risk international order with elevated signals", () => {
    const firstTimeHighQtyIntl = scoreOrderFraud({
      totalGHS: 2200,
      totalPairs: 6,
      isFirstTimeCustomer: true,
      isInternationalDhl: true,
      recentFailedOrders: 0,
    });

    expect(firstTimeHighQtyIntl.score).toBe(35);
    expect(firstTimeHighQtyIntl.level).toBe("medium");
    expect(firstTimeHighQtyIntl.reasons).toContain(
      "High pair count on first order"
    );

    const repeatedFailedIntl = scoreOrderFraud({
      totalGHS: 1800,
      totalPairs: 2,
      isFirstTimeCustomer: false,
      isInternationalDhl: true,
      recentFailedOrders: 2,
    });

    expect(repeatedFailedIntl.score).toBe(40);
    expect(repeatedFailedIntl.level).toBe("medium");
    expect(repeatedFailedIntl.reasons).toContain(
      "Multiple failed payment attempts in 24h"
    );
  });

  it("places a review hold on GHS 5,000+ orders with first-time high pair count", () => {
    const result = scoreOrderFraud({
      totalGHS: 5400,
      totalPairs: 6,
      isFirstTimeCustomer: true,
      isInternationalDhl: false,
      recentFailedOrders: 0,
    });

    expect(result.score).toBe(80);
    expect(result.level).toBe("review");
    expect(result.reasons).toContain("High-value order (GHS 5,000+)");
    expect(result.reasons).toContain("High pair count on first order");
  });

  it("places a review hold on GHS 5,000+ orders with repeated failed orders", () => {
    const result = scoreOrderFraud({
      totalGHS: 5000,
      totalPairs: 2,
      isFirstTimeCustomer: false,
      isInternationalDhl: false,
      recentFailedOrders: 2,
    });

    expect(result.score).toBe(85);
    expect(result.level).toBe("review");
    expect(result.reasons).toContain("High-value order (GHS 5,000+)");
    expect(result.reasons).toContain("Multiple failed payment attempts in 24h");
  });

  it("places a review hold on GHS 5,000+ international DHL orders", () => {
    const result = scoreOrderFraud({
      totalGHS: 5200,
      totalPairs: 3,
      isFirstTimeCustomer: false,
      isInternationalDhl: true,
      recentFailedOrders: 0,
    });

    expect(result.score).toBe(70);
    expect(result.level).toBe("review");
    expect(result.reasons).toContain("High-value order (GHS 5,000+)");
    expect(result.reasons).toContain("High-value international DHL shipment");
  });
});

describe("courier adapters when unconfigured", () => {
  const savedEnv: Partial<Record<(typeof COURIER_ENV_KEYS)[number], string>> = {};

  beforeEach(() => {
    for (const key of COURIER_ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of COURIER_ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("returns notConfigured for createSpeedafWaybill and fetchSpeedafTracking", async () => {
    const waybill = await createSpeedafWaybill(sampleGhanaOrder);
    expect(waybill.ok).toBe(false);
    if (!waybill.ok) {
      expect(waybill.notConfigured).toBe(true);
      expect(waybill.error).toBeTruthy();
    }

    const tracking = await fetchSpeedafTracking("SF-GH-9990001");
    expect(tracking.ok).toBe(false);
    if (!tracking.ok) {
      expect(tracking.notConfigured).toBe(true);
    }
  });

  it("returns notConfigured for createDhlWaybill and fetchDhlTracking", async () => {
    const waybill = await createDhlWaybill(sampleInternationalOrder);
    expect(waybill.ok).toBe(false);
    if (!waybill.ok) {
      expect(waybill.notConfigured).toBe(true);
      expect(waybill.error).toBeTruthy();
    }

    const tracking = await fetchDhlTracking("1234567890");
    expect(tracking.ok).toBe(false);
    if (!tracking.ok) {
      expect(tracking.notConfigured).toBe(true);
    }
  });

  it("maps Speedaf and DHL status codes to canonical tracking stages", () => {
    expect(mapSpeedafStatusToStage("Out for delivery with rider")).toBe(
      "Out for Delivery"
    );
    expect(mapSpeedafStatusToStage("Delivered and signed")).toBe("Delivered");
    expect(mapDhlStatusToStage("OK")).toBe("Delivered");
    expect(mapDhlStatusToStage("WC")).toBe("Out for Delivery");
    expect(mapDhlStatusToStage("CR")).toBe("Customs Processing");
  });
});
