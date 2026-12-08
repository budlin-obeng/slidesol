export interface LegalDocument {
  slug: string;
  title: string;
  updatedAt: string;
  summary: string;
  sections: { heading: string; body: string[] }[];
}

export const LEGAL_DOCUMENTS: Record<string, LegalDocument> = {
  "privacy-policy": {
    slug: "privacy-policy",
    title: "Privacy Policy",
    updatedAt: "December 2026",
    summary:
      "How SLIDESOL collects, uses, and protects your personal details across storefront orders, My SLIDESOL accounts, and courier dispatches.",
    sections: [
      {
        heading: "Information we collect",
        body: [
          "When you place an order or create a My SLIDESOL account, we collect your name, email address, phone and WhatsApp number, delivery address (including GhanaPost GPS or landmark details for Ghana orders), and optional birthday month and day for birthday discount eligibility.",
          "Payment credentials such as Mobile Money PINs or card details are never stored on SLIDESOL servers. All transactions are processed directly through Paystack.",
        ],
      },
      {
        heading: "How we use your information",
        body: [
          "We use your contact and shipping information to fulfill orders via Speedaf (Ghana) or DHL Express (International), send 10-stage order tracking notifications, process returns or exchanges, and respond to WhatsApp or email inquiries.",
        ],
      },
      {
        heading: "Your rights and data requests",
        body: [
          "You may update your saved addresses, profile details, or request account deletion at any time by contacting concierge@slidesol.com.",
        ],
      },
    ],
  },
  "terms-and-conditions": {
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    updatedAt: "December 2026",
    summary:
      "Terms governing purchases, pricing, sizing availability, and intellectual property on SLIDESOL.",
    sections: [
      {
        heading: "Pricing and currency",
        body: [
          "All SLIDESOL prices are anchored in Ghana Cedis (GHS). Informational USD, GBP, and EUR previews are provided for international convenience. Final settlement is processed in GHS via Paystack.",
        ],
      },
      {
        heading: "Order acceptance and inventory",
        body: [
          "Orders are confirmed once Paystack verifies settlement. Stock is reserved and decremented atomically upon payment confirmation to prevent overselling.",
        ],
      },
      {
        heading: "Intellectual property",
        body: [
          "All photography, slipper silhouettes, catalog codes, and editorial copy on this site belong exclusively to SLIDESOL.",
        ],
      },
    ],
  },
  "delivery-policy": {
    slug: "delivery-policy",
    title: "Delivery Policy",
    updatedAt: "December 2026",
    summary:
      "Domestic Ghana fulfillment via Speedaf and international express shipping via DHL.",
    sections: [
      {
        heading: "Ghana delivery (Speedaf)",
        body: [
          "Orders within Ghana are fulfilled via Speedaf with transparent regional flat rates: Greater Accra (GHS 40, 1–2 business days), Kumasi / Ashanti (GHS 50, 2–3 business days), and all other Ghana regions (GHS 70, 2–4 business days).",
          "At checkout, provide your Region, City/Area, and a nearby Landmark or GhanaPost GPS digital address so your rider reaches you smoothly.",
        ],
      },
      {
        heading: "International delivery (DHL Express)",
        body: [
          "Orders outside Ghana ship via DHL Express directly from our Accra fulfillment hub with zone flat rates: West Africa (GHS 350), UK & Europe (GHS 550), North America (GHS 650), and Rest of World (GHS 750).",
          "Destination customs duties or local import taxes, if levied by your country's customs authority, are payable directly to DHL upon delivery.",
        ],
      },
      {
        heading: "Unified order tracking",
        body: [
          "Every order receives a unique SLIDESOL number (SLD-2026-XXXX) and can be followed across all 10 fulfillment stages on our Track Order page.",
        ],
      },
    ],
  },
  "returns-and-refunds": {
    slug: "returns-and-refunds",
    title: "Returns & Refunds Policy",
    updatedAt: "December 2026",
    summary:
      "14-day unworn return and size exchange window for Ghana and international orders.",
    sections: [
      {
        heading: "Eligibility",
        body: [
          "Unworn SLIDESOL slippers in their original dust bag and box may be returned or exchanged within 14 calendar days of delivery.",
          "Please try slippers on a clean, carpeted indoor surface before outdoor wear, as scuffed outsoles cannot be accepted for exchange or refund.",
        ],
      },
      {
        heading: "How to start a return or exchange",
        body: [
          "Submit a self-service Return or Exchange request inside My SLIDESOL (/account) using your order number, or reach Client Services via WhatsApp for Accra drop-off at our Osu Flagship.",
        ],
      },
      {
        heading: "Refund timing",
        body: [
          "Once inspected by our Accra fulfillment team, approved refunds are issued back to your original Paystack Mobile Money or card channel within 5–7 business days.",
        ],
      },
    ],
  },
  "payment-policy": {
    slug: "payment-policy",
    title: "Payment Policy",
    updatedAt: "December 2026",
    summary:
      "Secure GHS settlement powered exclusively by Paystack across Mobile Money and cards.",
    sections: [
      {
        heading: "Accepted payment methods",
        body: [
          "SLIDESOL accepts MTN Mobile Money (MoMo), Telecel Cash, AT Money, Visa, and Mastercard through Paystack.",
        ],
      },
      {
        heading: "Security and verification",
        body: [
          "Every transaction is verified cryptographically via Paystack's server-side verification and signed HMAC SHA-512 webhooks before your order moves to Payment Confirmed.",
        ],
      },
    ],
  },
  "cookie-policy": {
    slug: "cookie-policy",
    title: "Cookie Policy",
    updatedAt: "December 2026",
    summary:
      "Essential cookies and local storage used for your shopping bag, currency preview, and session.",
    sections: [
      {
        heading: "Essential session cookies",
        body: [
          "We use a single HTTP-only authentication cookie (slidesol_session) to keep you signed in to My SLIDESOL or the Admin Portal securely.",
        ],
      },
      {
        heading: "Local browser preferences",
        body: [
          "Your shopping bag, wishlist guest selection, recently viewed slippers, and preferred display currency (GHS, USD, GBP, EUR) are stored locally in your browser so they persist between visits.",
        ],
      },
    ],
  },
};

export const LEGAL_SLUGS = Object.keys(LEGAL_DOCUMENTS);
