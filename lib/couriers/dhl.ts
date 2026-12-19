import type { TrackingStage } from "@/lib/tracking-stages";
import { isPlaceholderValue } from "@/lib/notifications";
import type {
  WaybillResult,
  TrackingPollResult,
  WaybillOrderInput,
} from "./speedaf";

export type { WaybillResult, TrackingPollResult, WaybillOrderInput };

const DEFAULT_DHL_API_URL = "https://express.api.dhl.com/mydhlapi";
const COURIER_TIMEOUT_MS = 10_000;

function hasConfiguredValue(value: string | undefined): boolean {
  const trimmed = (value || "").trim();
  return Boolean(trimmed) && !isPlaceholderValue(trimmed);
}

function getDhlConfig(): {
  apiKey: string;
  apiSecret: string;
  accountNumber: string;
  apiUrl: string;
  authHeader: string;
} | null {
  const apiKey = (process.env.DHL_API_KEY || "").trim();
  const apiSecret = (process.env.DHL_API_SECRET || "").trim();
  const accountNumber = (process.env.DHL_ACCOUNT_NUMBER || "").trim();

  if (
    !hasConfiguredValue(apiKey) ||
    !hasConfiguredValue(apiSecret) ||
    !hasConfiguredValue(accountNumber)
  ) {
    return null;
  }

  const rawUrl = (process.env.DHL_API_URL || DEFAULT_DHL_API_URL)
    .trim()
    .replace(/\/+$/, "");

  const authHeader = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;

  return {
    apiKey,
    apiSecret,
    accountNumber,
    apiUrl: rawUrl || DEFAULT_DHL_API_URL,
    authHeader,
  };
}

function resolveCountryCode(countryName: string): string {
  const normalized = countryName.trim().toLowerCase();
  if (/^[a-z]{2}$/i.test(countryName.trim())) {
    return countryName.trim().toUpperCase();
  }
  const map: Record<string, string> = {
    "united kingdom": "GB",
    uk: "GB",
    "united states": "US",
    usa: "US",
    canada: "CA",
    germany: "DE",
    france: "FR",
    netherlands: "NL",
    italy: "IT",
    spain: "ES",
    belgium: "BE",
    switzerland: "CH",
    nigeria: "NG",
    "south africa": "ZA",
    kenya: "KE",
    "united arab emirates": "AE",
    uae: "AE",
    australia: "AU",
    ghana: "GH",
  };
  return map[normalized] || "GB";
}

export function mapDhlStatusToStage(
  rawCodeOrDescription: string
): TrackingStage | undefined {
  const trimmed = rawCodeOrDescription.trim();
  if (!trimmed) return undefined;

  const upper = trimmed.toUpperCase();
  // Standard DHL Express checkpoint codes
  if (upper === "OK" || upper === "DELIVERED") return "Delivered";
  if (upper === "WC" || upper === "FD") return "Out for Delivery";
  if (upper === "CR" || upper === "CD" || upper === "IC" || upper === "CI") {
    return "Customs Processing";
  }
  if (
    upper === "OH" ||
    upper === "NH" ||
    upper === "RT" ||
    upper === "BA" ||
    upper === "CA" ||
    upper === "RD"
  ) {
    return "Delivery Exception";
  }
  if (
    upper === "DF" ||
    upper === "AF" ||
    upper === "PL" ||
    upper === "AR" ||
    upper === "TR" ||
    upper === "PO"
  ) {
    return "In Transit";
  }
  if (upper === "PU" || upper === "RW") return "Shipped";

  const lower = trimmed.toLowerCase();
  if (
    lower.includes("delivered") &&
    !lower.includes("out for") &&
    !lower.includes("undeliver") &&
    !lower.includes("not delivered")
  ) {
    return "Delivered";
  }
  if (
    lower.includes("out for delivery") ||
    lower.includes("with delivery courier") ||
    lower.includes("scheduled for delivery")
  ) {
    return "Out for Delivery";
  }
  if (
    lower.includes("customs") ||
    lower.includes("clearance") ||
    lower.includes("import") ||
    lower.includes("duty")
  ) {
    return "Customs Processing";
  }
  if (
    lower.includes("exception") ||
    lower.includes("on hold") ||
    lower.includes("undeliverable") ||
    lower.includes("returned") ||
    lower.includes("address") ||
    lower.includes("failed")
  ) {
    return "Delivery Exception";
  }
  if (
    lower.includes("transit") ||
    lower.includes("departed") ||
    lower.includes("arrived") ||
    lower.includes("processed at") ||
    lower.includes("facility")
  ) {
    return "In Transit";
  }
  if (
    lower.includes("picked up") ||
    lower.includes("shipment picked up") ||
    lower.includes("collected")
  ) {
    return "Shipped";
  }

  return undefined;
}

export async function createDhlWaybill(
  order: WaybillOrderInput
): Promise<WaybillResult> {
  const config = getDhlConfig();
  if (!config) {
    return {
      ok: false,
      notConfigured: true,
      error: "DHL Express API credentials are not configured yet.",
    };
  }

  const totalPairs = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const weightKg = Number(Math.max(0.6, totalPairs * 0.7).toFixed(2));
  const plannedDate = new Date(Date.now() + 2 * 60 * 60 * 1000)
    .toISOString()
    .replace(/\.\d{3}Z$/, " GMT+00:00");

  const payload = {
    plannedShippingDateAndTime: plannedDate,
    pickup: { isRequested: false },
    productCode: "P",
    accounts: [
      {
        typeCode: "shipper",
        number: config.accountNumber,
      },
    ],
    customerDetails: {
      shipperDetails: {
        postalAddress: {
          postalCode: "00233",
          cityName: "Accra",
          countryCode: "GH",
          addressLine1: "SLIDESOL Accra (MR8V+2X, La-Nkwantanang-Madina, Accra)",
        },
        contactInformation: {
          email: process.env.SLIDESOL_DISPATCH_EMAIL || "concierge@slidesol.com",
          phone: process.env.SLIDESOL_DISPATCH_PHONE || "+233302000000",
          companyName: "SLIDESOL",
          fullName: "SLIDESOL Dispatch",
        },
      },
      receiverDetails: {
        postalAddress: {
          postalCode: order.shippingAddress.postalCode || "00000",
          cityName: order.shippingAddress.city,
          countryCode: resolveCountryCode(order.shippingAddress.country),
          addressLine1:
            order.shippingAddress.streetAddress ||
            order.shippingAddress.landmarkOrGps ||
            order.shippingAddress.city,
        },
        contactInformation: {
          email: order.customer.email,
          phone: order.customer.phone,
          companyName: order.customer.fullName,
          fullName: order.customer.fullName,
        },
      },
    },
    content: {
      isCustomsDeclarable: true,
      declaredValue: order.pricing.totalGHS,
      declaredValueCurrency: "GHS",
      description: `SLIDESOL Luxury Slippers (${order.orderNumber})`,
      incoterm: "DAP",
      unitOfMeasurement: "metric",
      packages: [
        {
          weight: weightKg,
          dimensions: { length: 34, width: 24, height: 14 },
          customerReferences: [{ value: order.orderNumber }],
        },
      ],
    },
  };

  try {
    const res = await fetch(`${config.apiUrl}/shipments`, {
      method: "POST",
      headers: {
        Authorization: config.authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(COURIER_TIMEOUT_MS),
    });

    const json = (await res.json().catch(() => null)) as {
      detail?: string;
      message?: string;
      shipmentTrackingNumber?: string;
      trackingUrl?: string;
      packages?: Array<{ trackingNumber?: string }>;
      documents?: Array<{ url?: string; typeCode?: string }>;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error:
          json?.detail ||
          json?.message ||
          `DHL Express shipment request failed with status ${res.status}.`,
      };
    }

    const trackingNumber = (
      json?.shipmentTrackingNumber ||
      json?.packages?.[0]?.trackingNumber ||
      ""
    ).trim();

    if (!trackingNumber) {
      return {
        ok: false,
        error:
          json?.detail ||
          json?.message ||
          "DHL Express did not return a shipment tracking number.",
      };
    }

    const labelUrl = (
      json?.documents?.find((doc) => doc.url)?.url ||
      json?.trackingUrl ||
      ""
    ).trim();

    return {
      ok: true,
      trackingNumber,
      ...(labelUrl ? { labelUrl } : {}),
      courier: "DHL",
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "DHL Express request timed out after 10 seconds."
        : "Unable to reach DHL Express API to generate waybill.";
    return { ok: false, error: message };
  }
}

export async function fetchDhlTracking(
  trackingNumber: string
): Promise<TrackingPollResult> {
  const config = getDhlConfig();
  if (!config) {
    return {
      ok: false,
      notConfigured: true,
      error: "DHL Express API credentials are not configured yet.",
    };
  }

  const trimmedTracking = trackingNumber.trim();
  if (!trimmedTracking) {
    return { ok: false, error: "Tracking number is required." };
  }

  try {
    const res = await fetch(
      `${config.apiUrl}/shipments/${encodeURIComponent(trimmedTracking)}/tracking`,
      {
        method: "GET",
        headers: {
          Authorization: config.authHeader,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(COURIER_TIMEOUT_MS),
      }
    );

    const json = (await res.json().catch(() => null)) as {
      detail?: string;
      message?: string;
      shipments?: Array<{
        status?: string;
        events?: Array<{
          typeCode?: string;
          description?: string;
          serviceArea?: Array<{ description?: string }>;
        }>;
      }>;
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        error:
          json?.detail ||
          json?.message ||
          `DHL Express tracking request failed with status ${res.status}.`,
      };
    }

    const shipment = Array.isArray(json?.shipments)
      ? json.shipments[0]
      : undefined;
    const events = Array.isArray(shipment?.events) ? shipment.events : [];
    const latestEvent = events.length > 0 ? events[events.length - 1] : undefined;

    const rawCode = (latestEvent?.typeCode || "").trim();
    const description = (
      latestEvent?.description ||
      shipment?.status ||
      ""
    ).trim();
    const location = (latestEvent?.serviceArea?.[0]?.description || "").trim();

    const stage =
      mapDhlStatusToStage(rawCode) || mapDhlStatusToStage(description);

    const noteParts = [description, location ? `(${location})` : ""].filter(
      Boolean
    );
    const note = noteParts.join(" ").trim();
    const rawStatus = rawCode || description;

    return {
      ok: true,
      ...(stage ? { stage } : {}),
      ...(note ? { note: note.slice(0, 280) } : {}),
      ...(rawStatus ? { rawStatus } : {}),
    };
  } catch (err) {
    const message =
      err instanceof Error && err.name === "TimeoutError"
        ? "DHL Express tracking request timed out after 10 seconds."
        : "Unable to reach DHL Express tracking API.";
    return { ok: false, error: message };
  }
}
