export interface FaqItem {
  id: string;
  category: "Delivery" | "Payments" | "Sizing" | "Returns" | "International";
  question: string;
  answer: string;
}

export const FAQ_CATEGORIES: FaqItem["category"][] = [
  "Delivery",
  "Payments",
  "Sizing",
  "Returns",
  "International",
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "del-ghana",
    category: "Delivery",
    question: "How does Ghana nationwide delivery work?",
    answer:
      "All Ghana orders are stocked locally in Accra and dispatched via Speedaf. Flat delivery rates apply by region: Greater Accra is GHS 40 (1–2 business days), Kumasi / Ashanti is GHS 50 (2–3 business days), and all other Ghana regions are GHS 70 (2–4 business days). Provide your Region, City/Area, and Landmark or GhanaPost GPS at checkout — no postal code is required.",
  },
  {
    id: "del-track",
    category: "Delivery",
    question: "How do I track my SLIDESOL order?",
    answer:
      "Every order receives a unique SLIDESOL order number (e.g. SLD-2026-A4F9C2). Visit our Track Your Order page with your order number and checkout email or phone number to follow all 10 fulfillment stages for both Speedaf and DHL without leaving SLIDESOL.",
  },
  {
    id: "pay-methods",
    category: "Payments",
    question: "Which payment methods are accepted?",
    answer:
      "SLIDESOL processes all payments securely in Ghana Cedis (GHS) via Paystack. You can pay using MTN Mobile Money (MoMo), Telecel Cash, AT Money, Visa, or Mastercard.",
  },
  {
    id: "pay-currency",
    category: "Payments",
    question: "I browsed in USD, GBP, or EUR — why does Paystack charge in GHS?",
    answer:
      "USD, GBP, and EUR prices are informational previews for international convenience. Final settlement is processed in our base currency (GHS) via Paystack, and your card issuer converts the GHS amount automatically at your bank's exchange rate.",
  },
  {
    id: "size-scanner",
    category: "Sizing",
    question: "How do I choose the right slipper size?",
    answer:
      "Use our built-in Foot Size Scanner on any product page or at /fit-finder. Place your bare foot flat on an A4 sheet of paper (29.7 cm) or beside an ID/payment card, capture a photo with your phone camera, and our browser-based scanner calculates your foot length in centimeters and recommended EU size. All processing happens locally on your device.",
  },
  {
    id: "size-between",
    category: "Sizing",
    question: "What if I am between two EU sizes or have a wide instep?",
    answer:
      "Because SLIDESOL slippers are open-toe lifestyle slides, stepping up one EU size gives comfortable heel clearance and strap volume if you sit between sizes or prefer a relaxed warm-weather fit.",
  },
  {
    id: "ret-window",
    category: "Returns",
    question: "What is your return and size exchange policy?",
    answer:
      "Unworn slippers in their original dust bag and box may be returned or exchanged within 14 calendar days of delivery. Always try slippers indoors on a clean surface first, as scuffed outsoles cannot be accepted. Start a request inside My SLIDESOL (/account) or drop off at our Accra or Kumasi store.",
  },
  {
    id: "ret-refund",
    category: "Returns",
    question: "How long do approved refunds take?",
    answer:
      "Once inspected by our Accra fulfillment team, approved refunds are issued back to your original Paystack Mobile Money or card channel within 5–7 business days.",
  },
  {
    id: "intl-dhl",
    category: "International",
    question: "Do you ship SLIDESOL slippers internationally?",
    answer:
      "Yes. All international orders ship directly from Accra via DHL Express with transparent zone flat rates: West Africa (GHS 350, 3–5 business days), UK & Europe (GHS 550, 4–6 business days), North America (GHS 650, 5–7 business days), and Rest of World (GHS 750, 5–8 business days).",
  },
  {
    id: "intl-customs",
    category: "International",
    question: "Are international customs duties included at checkout?",
    answer:
      "Destination customs duties or local import fees, where applicable by your country's customs authority, are not added at checkout and are collected directly by DHL upon entry into your destination country.",
  },
];
