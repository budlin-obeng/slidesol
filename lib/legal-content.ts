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
    updatedAt: "April 2026",
    summary:
      "How SLIDESOL collects, uses, retains, and protects your personal data under the Ghana Data Protection Act, 2012 (Act 843) and GDPR Articles 13–17.",
    sections: [
      {
        heading: "Data controller and Ghana Act 843 compliance",
        body: [
          "SLIDESOL is the data controller responsible for personal data collected through our storefront, My SLIDESOL accounts, and courier dispatches. We process personal data in compliance with the Ghana Data Protection Act, 2012 (Act 843) under the oversight of the Data Protection Commission (DPC) of Ghana, and in alignment with Articles 13–17 of the EU/UK General Data Protection Regulation (GDPR) for international clients.",
          "For any privacy question, data request, or compliance inquiry, contact our Data Protection Officer at privacy@slidesol.com. You also have the right to lodge a complaint with the Data Protection Commission of Ghana or your local supervisory authority.",
        ],
      },
      {
        heading: "Information we collect",
        body: [
          "When you place an order or create a My SLIDESOL account, we collect your name, email address, phone and WhatsApp number, delivery address (including GhanaPost GPS or landmark details for Ghana orders, or street and postal code for international orders), and optional birthday month and day for birthday discount eligibility.",
          "Payment credentials such as Mobile Money PINs or card details are never stored on SLIDESOL servers. All transactions are processed directly through Paystack.",
        ],
      },
      {
        heading: "Lawful basis and how we use your information",
        body: [
          "Contract fulfillment: we use your contact and shipping details to process orders, dispatch deliveries via Speedaf (Ghana) or DHL Express (International), send 10-stage order tracking updates, and manage returns or exchanges.",
          "Legal obligation: we retain financial transaction records and order ledgers as required by Ghanaian tax and commercial law.",
          "Consent: we send newsletter releases, back-in-stock alerts, and load optional analytics cookies only where you have given clear consent, which you may withdraw at any time.",
        ],
      },
      {
        heading: "Data retention periods",
        body: [
          "Financial order ledgers, order numbers, item totals, and Paystack payment references are retained for 6 years in compliance with Ghana Revenue Authority (GRA) statutory tax and accounting requirements.",
          "My SLIDESOL account profiles, saved addresses, and wishlists are retained while your account remains active or until you request erasure. Newsletter and back-in-stock subscriptions are retained until you unsubscribe or delete your data.",
        ],
      },
      {
        heading: "Cross-border data processors",
        body: [
          "To operate our storefront and deliver orders in Ghana and worldwide, we share only the necessary data with trusted processors operating under strict confidentiality and security safeguards: Paystack (GHS payment settlement), Clerk (authentication and session security), MongoDB Atlas (encrypted cloud database hosting), Cloudinary (product media delivery), Resend (transactional email), Arkesel (Ghana SMS order updates), Speedaf (domestic Ghana delivery), and DHL Express (international delivery and customs clearance).",
          "Where personal data is transferred outside Ghana or the EEA, we rely on contractual data protection safeguards and processor security standards consistent with Act 843 and GDPR.",
        ],
      },
      {
        heading: "Your rights under Act 843 and GDPR (Articles 13–17)",
        body: [
          "Access and data export: you may download a machine-readable JSON copy of your SLIDESOL profile, orders, reviews, returns, and subscriptions at any time from My SLIDESOL under Profile > Data & privacy.",
          "Rectification: you may update your name, phone number, and saved addresses directly in My SLIDESOL or request corrections via privacy@slidesol.com.",
          "Erasure: you may anonymize your SLIDESOL profile, remove saved addresses and marketing subscriptions, and scrub personal contact details from past orders directly in My SLIDESOL under Profile > Data & privacy, or by emailing privacy@slidesol.com. Anonymized order totals and order numbers are retained for 6 years to meet Ghana GRA statutory obligations.",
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
          "Submit a self-service Return or Exchange request inside My SLIDESOL (/account) using your order number, or reach Client Services via WhatsApp for drop-off at our Accra or Kumasi store.",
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
    updatedAt: "April 2026",
    summary:
      "Essential authentication cookies, local browser storage, and consent-gated analytics used on SLIDESOL.",
    sections: [
      {
        heading: "Strictly necessary authentication cookies (Clerk)",
        body: [
          "SLIDESOL uses Clerk to manage secure sign-in sessions for My SLIDESOL and the Admin Portal. Clerk sets strictly necessary HTTP-only session and security cookies (such as __session and __client_uat) to authenticate your account and protect against unauthorized requests.",
          "Because these cookies are essential for account security and core storefront functionality, they remain active whenever you sign in.",
        ],
      },
      {
        heading: "Local browser storage",
        body: [
          "Your shopping bag, guest wishlist, recently viewed slippers, preferred display currency (GHS, USD, GBP, EUR), and cookie consent preference are stored locally in your browser storage so they persist between visits without sending unnecessary tracking cookies.",
        ],
      },
      {
        heading: "Consent-gated analytics cookies (Google Analytics 4)",
        body: [
          "Google Analytics 4 cookies (_ga and _ga_*) help us understand aggregate storefront traffic and improve our catalog experience. These scripts and cookies are strictly consent-gated and are only loaded after you explicitly accept analytics cookies.",
          "If you decline analytics cookies or have not yet given consent, Google Analytics 4 is not loaded. You can update your preference at any time or contact privacy@slidesol.com with any questions.",
        ],
      },
    ],
  },
};

export const LEGAL_SLUGS = Object.keys(LEGAL_DOCUMENTS);
