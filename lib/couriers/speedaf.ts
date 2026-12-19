import type { TrackingStage } from "@/lib/tracking-stages";
import { isPlaceholderValue } from "@/lib/notifications";

export type WaybillResult =
  | {
      ok: true;
      trackingNumber: string;
      labelUrl?: string;
      courier: "Speedaf" | "DHL";
    }
  | {
      ok: false;
      notConfigured?: boolean;
      error: string;
    };

export type TrackingPollResult =
  | {
      ok: true;
      stage?: TrackingStage;
      note?: string;
      rawStatus?: string;
    }
  | {
      ok: false;
      notConfigured?: boolean;
      error: string;
    };

export interface WaybillOrderInput {
  orderNumber: string;
  customer: {
    fullName: string;
    email: string;
    phone: string;
  };
  shippingAddress: {
    country: string;
    region?: string;
    city: string;
    landmarkOrGps?: string;
    streetAddress?: string;
    postalCode?: string;
  };
  items: {
    productCode: string;
    name: string;
    color: string;
    size: string;
    quantity: number;
    unitPriceGHS: number;
  }[];
  pricing: {
    totalGHS: number;
  };
}

const DEFAULT_SPEEDAF_API_URL = "https://apis.speedaf.com/open-api/express";
const COURIER_TIMEOUT_MS = 10_000;

function hasConfiguredValue(value: string | undefined): boolean {
  const trimmed = (value || "").trim();
  return Boolean(trimmed) && !isPlaceholderValue(trimmed);
}

function getSpeedafConfig(): {
  apiKey: string;
  customerCode: string;
  apiUrl: string;
} | null {
  const apiKey = (process.env.SPEEDAF_API_KEY || "").trim();
  const customerCode = (process.env.SPEEDAF_CUSTOMER_CODE || "").trim();
  if (!hasConfiguredValue(apiKey) || !hasConfiguredValue(customerCode)) {
    return null;
  }
  const rawUrl = (process.env.SPEEDAF_API_URL || DEFAULT_SPEEDAF_API_URL)
    .trim()
    .replace(/\/+$/, "");
  return {
    apiKey,
    customerCode,
    apiUrl: rawUrl || DEFAULT_SPEEDAF_API_URL,
  };
}

export function mapSpeedafStatusToStage(
  rawStatus: string
): TrackingStage | undefined {
  const normalized = rawStatus.trim().toLowerCase();
  if (!normalized) return undefined;

  if (
    normalized.includes("deliver") &&
    !normalized.includes("out for") &&
    !normalized.includes("fail") &&
    !normalized.includes("exception") &&
    !normalized.includes("undeliver")
  ) {
    return "Delivered";
  }
  if (
    normalized.includes("signed") ||
    normalized === "pod" ||
    normalized.includes("received by recipient")
  ) {
    return "Delivered";
  }
  if (
    normalized.includes("out for delivery") ||
    normalized.includes("delivering") ||
    normalized.includes("dispatch for delivery") ||
    normalized.includes("with courier") ||
    normalized.includes("assigned to rider")
  ) {
    return "Out for Delivery";
  }
  if (
    normalized.includes("customs") ||
    normalized.includes("clearance") ||
    normalized.includes("import")
  ) {
    return "Customs Processing";
  }
  if (
    normalized.includes("exception") ||
    normalized.includes("fail") ||
    normalized.includes("undeliver") ||
    normalized.includes("return") ||
    normalized.includes("hold") ||
    normalized.includes("problem") ||
    normalized.includes("reject")
  ) {
    return "Delivery Exception";
  }
  if (
    normalized.includes("transit") ||
    normalized.includes("arrived") ||
    normalized.includes("departed") ||
    normalized.includes("hub") ||
    normalized.includes("sorting") ||
    normalized.includes("linehaul") ||
    normalized.includes("center")
  ) {
    return "In Transit";
  }
  if (
    normalized.includes("picked up") ||
    normalized.includes("pickup") ||
    normalized.includes("collected") ||
    normalized.includes("shipped") ||
    normalized.includes("origin")
  ) {
    return "Shipped";
  }

  return undefined;
}

export async function createSpeedafWaybill(
  order: WaybillOrderInput
): Promise<WaybillResult> {
  const config = getSpeedafConfig();
  if (!config) {
    return {
      ok: false,
      notConfigured: true,
      error: "Speedaf API credentials are not configured yet.",
    };
  }

  const totalPairs = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const weightKg = Number(Math.max(0.5, totalPairs * 0.65).toFixed(2));
  const addressLine = [
    order.shippingAddress.landmarkOrGps,
    order.shippingAddress.streetAddress,
    order.shippingAddress.city,
    order.shippingAddress.region,
  ]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join(", ");

  const payload = {
    customerCode: config.customerCode,
    platformSource: "SLIDESOL",
    customOrderNo: order.orderNumber,
    senderName: "SLIDESOL Accra",
    senderPhone: process.env.SLIDESOL_DISPATCH_PHONE || "+233302000000",
    senderCountryCode: "GH",
    senderProvinceName: "Greater Accra",
    senderCityName: "Accra",
    senderAddress: "SLIDESOL Accra (MR8V+2X, La-Nkwantanang-Madina, Accra)",
    receiverName: order.customer.fullName,
    receiverPhone: order.customer.phone,
    receiverEmail: order.customer.email,
    receiverCountryCode: "GH",
    receiverProvinceName: order.shippingAddress.region || "Greater Accra",
    receiverCityName: order.shippingAddress.city,
    receiverAddress: addressLine || order.shippingAddress.city,
    parcelWeight: weightKg,
    pieceCount: Math.max(1, totalPairs),
    declaredValue: order.pricing.totalGHS,
    currency: "GHS",
    goodsDescription: order.items
      .map((item) => `${item.name} (${item.color}, EU ${item.size}) x${item.quantity}`)
      .join("; ")
      .slice(0, 240),
  };

  try {
    const res = await fetch(`${config.apiUrl}/order/createOrder`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "X-Customer-Code": config.customerCode,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(COURIER_TIMEOUT_MS),
    });

    const json = (await res.json().catch(() => null)) as {
      success?: boolean;
      code?: string | number;
      message?: string;
      billCode?: string;
      waybillNo?: string;
      trackingNumber?: string;
      labelUrl?: string;
      data?: {
        billCode?: string;
        waybillNo?: string;
        trackingNumber?: string;
        labelUrl?: string;
      };
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error:
          json?.message ||
          `Speedaf waybill request failed with status ${res.status}.`,
      };
    }

    const trackingNumber = (
      json?.data?.billCode ||
      json?.data?.waybillNo ||
      json?.data?.trackingNumber ||
      json?.billCode ||
      json?.waybillNo ||
      json?.trackingNumber ||
      ""
    ).trim();

    if (!trackingNumber) {
      return {
        ok: false,
        error:
          json?.message ||
          "Speedaf did not return a tracking number for this order.",
      };
    }

    const labelUrl = (
      json?.data?.labelUrl ||
      json?.labelUrl ||
      ""
    ).trim();

    return {
      ok: true,
      trackingNumber,
      ...(labelUrl ? { labelUrl } : {}),
      courier: "Speedaf",
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "Speedaf request timed out after 10 seconds."
        : "Unable to reach Speedaf API to generate waybill.";
    return { ok: false, error: message };
  }
}

export async function fetchSpeedafTracking(
  trackingNumber: string
): Promise<TrackingPollResult> {
  const config = getSpeedafConfig();
  if (!config) {
    return {
      ok: false,
      notConfigured: true,
      error: "Speedaf API credentials are not configured yet.",
    };
  }

  const trimmedTracking = trackingNumber.trim();
  if (!trimmedTracking) {
    return { ok: false, error: "Tracking number is required." };
  }

  try {
    const res = await fetch(`${config.apiUrl}/track/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "X-Customer-Code": config.customerCode,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        customerCode: config.customerCode,
        mailNoList: [trimmedTracking],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(COURIER_TIMEOUT_MS),
    });

    const json = (await res.json().catch(() => null)) as {
      message?: string;
      data?: Array<{
        status?: string;
        tracks?: Array<{
          action?: string;
          msgContent?: string;
          status?: string;
          description?: string;
          time?: string;
        }>;
      }>;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error:
          json?.message ||
          `Speedaf tracking query failed with status ${res.status}.`,
      };
    }

    const record = Array.isArray(json?.data) ? json.data[0] : undefined;
    const latestTrack =
      record && Array.isArray(record.tracks) && record.tracks.length > 0
        ? record.tracks[0]
        : undefined;

    const rawStatus = (
      latestTrack?.action ||
      latestTrack?.status ||
      record?.status ||
      latestTrack?.description ||
      latestTrack?.msgContent ||
      ""
    ).trim();

    const note = (
      latestTrack?.msgContent ||
      latestTrack?.description ||
      rawStatus ||
      ""
    ).trim();

    const stage = mapSpeedafStatusToStage(
      [rawStatus, note].filter(Boolean).join(" ")
    );

    return {
      ok: true,
      ...(stage ? { stage } : {}),
      ...(note ? { note: note.slice(0, 280) } : {}),
      ...(rawStatus ? { rawStatus } : {}),
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "Speedaf tracking request timed out after 10 seconds."
        : "Unable to reach Speedaf tracking API.";
    return { ok: false, error: message };
  }
}
