export const GHANA_REGIONS = [
  "Greater Accra",
  "Ashanti",
  "Central",
  "Western",
  "Eastern",
  "Northern",
  "Volta",
  "Bono",
  "Bono East",
  "Ahafo",
  "Upper East",
  "Upper West",
  "Western North",
  "Oti",
  "Savannah",
  "North East",
] as const;

export const SUPPORTED_COUNTRIES = [
  "Ghana",
  "Nigeria",
  "Côte d'Ivoire",
  "Senegal",
  "Togo",
  "Benin",
  "United Kingdom",
  "France",
  "Germany",
  "Italy",
  "Netherlands",
  "Spain",
  "United States",
  "Canada",
  "South Africa",
  "Kenya",
  "United Arab Emirates",
  "Australia",
  "Other International",
] as const;

const GHANA_REGION_MAP = new Map<string, string>(
  GHANA_REGIONS.map((region) => [region.toLowerCase(), region])
);

const WEST_AFRICA_COUNTRIES = new Set(
  ["Nigeria", "Côte d'Ivoire", "Cote d'Ivoire", "Senegal", "Togo", "Benin"].map((c) =>
    c.toLowerCase()
  )
);

const UK_EUROPE_COUNTRIES = new Set(
  ["United Kingdom", "France", "Germany", "Italy", "Netherlands", "Spain"].map((c) =>
    c.toLowerCase()
  )
);

const NORTH_AMERICA_COUNTRIES = new Set(
  ["United States", "Canada"].map((c) => c.toLowerCase())
);

export function canonicalizeGhanaRegion(region: string): string | null {
  const normalized = (region || "").trim().toLowerCase();
  return GHANA_REGION_MAP.get(normalized) ?? null;
}

export const GHANA_PICKUP_STORES = [
  "Osu Flagship, Accra",
  "East Legon Salon, Accra",
  "Kumasi Stockist, Ashanti",
] as const;

export interface ShippingQuote {
  courier: "Speedaf" | "DHL";
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  feeGHS: number;
  zoneLabel: string;
  estimatedDelivery: string;
  customsNotice?: string;
}

export function calculateShipping(params: {
  country: string;
  region?: string;
  city?: string;
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
}): ShippingQuote {
  const normalizedCountry = (params.country || "Ghana").trim();
  const countryLower = normalizedCountry.toLowerCase();

  if (countryLower === "ghana") {
    if (params.deliveryMethod === "pickup") {
      const store = (params.pickupStore || "").trim() || "Osu Flagship, Accra";
      return {
        courier: "Speedaf",
        deliveryMethod: "pickup",
        pickupStore: store,
        feeGHS: 0,
        zoneLabel: `In-Store Pickup · ${store}`,
        estimatedDelivery: "Ready within 2–4 hours",
      };
    }

    const canonicalRegion =
      canonicalizeGhanaRegion(params.region || "") || (params.region || "").trim();
    const regionLower = canonicalRegion.toLowerCase();

    if (regionLower === "greater accra") {
      return {
        courier: "Speedaf",
        deliveryMethod: "delivery",
        feeGHS: 40,
        zoneLabel: "Speedaf · Greater Accra",
        estimatedDelivery: "1–2 business days",
      };
    }

    if (regionLower === "ashanti") {
      return {
        courier: "Speedaf",
        deliveryMethod: "delivery",
        feeGHS: 50,
        zoneLabel: "Speedaf · Kumasi / Ashanti",
        estimatedDelivery: "2–3 business days",
      };
    }

    return {
      courier: "Speedaf",
      deliveryMethod: "delivery",
      feeGHS: 70,
      zoneLabel: `Speedaf · ${canonicalRegion || "Other Ghana Regions"}`,
      estimatedDelivery: "2–4 business days",
    };
  }

  const customsNotice =
    "International orders are dispatched via DHL Express from Accra. Destination customs duties or import fees, where applicable, are collected directly by DHL upon entry.";

  if (WEST_AFRICA_COUNTRIES.has(countryLower)) {
    return {
      courier: "DHL",
      deliveryMethod: "delivery",
      feeGHS: 350,
      zoneLabel: "DHL Express · West Africa",
      estimatedDelivery: "3–5 business days",
      customsNotice,
    };
  }

  if (UK_EUROPE_COUNTRIES.has(countryLower)) {
    return {
      courier: "DHL",
      deliveryMethod: "delivery",
      feeGHS: 550,
      zoneLabel: "DHL Express · UK & Europe",
      estimatedDelivery: "4–6 business days",
      customsNotice,
    };
  }

  if (NORTH_AMERICA_COUNTRIES.has(countryLower)) {
    return {
      courier: "DHL",
      deliveryMethod: "delivery",
      feeGHS: 650,
      zoneLabel: "DHL Express · North America",
      estimatedDelivery: "5–7 business days",
      customsNotice,
    };
  }

  return {
    courier: "DHL",
    deliveryMethod: "delivery",
    feeGHS: 750,
    zoneLabel: "DHL Express · Worldwide",
    estimatedDelivery: "5–8 business days",
    customsNotice,
  };
}
