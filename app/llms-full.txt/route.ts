import { NextResponse } from "next/server";
import { SITE_CONFIG } from "@/lib/site-config";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { FAQ_ITEMS } from "@/lib/faq-data";

export const revalidate = 300;

export async function GET() {
  const { products } = await getAllProductsSafe();

  const storeSection = SITE_CONFIG.stores.map((s) =>
    [
      `### ${s.name}`,
      `- City / Region: ${s.city}, ${s.region}, ${s.country}`,
      `- Address: ${s.address}`,
      `- Plus Code: ${s.plusCode}`,
      `- GhanaPost GPS: ${s.ghanaPostGps}`,
      `- Coordinates: ${s.coordinates.lat}, ${s.coordinates.lng}`,
      `- Google Maps: https://www.google.com/maps/search/?api=1&query=${s.coordinates.lat},${s.coordinates.lng}`,
      `- Hours: ${s.hours}`,
      `- Phone: ${s.phone}`,
      `- Services: ${s.services.join(", ")}`,
    ].join("\n")
  );

  const productSection = products.map((p) => {
    const inStock = p.variants.some((v) => v.sizes.some((s) => s.stock > 0));
    const colorSummaries = p.variants.map((v) => {
      const availableSizes = v.sizes
        .filter((s) => s.stock > 0)
        .map((s) => `EU ${s.size}`);
      return `${v.colorName} (${availableSizes.length > 0 ? availableSizes.join(", ") : "Sold out"})`;
    });
    const storeNames = SITE_CONFIG.stores
      .filter((s) => (p.availableStores ?? []).includes(s.id))
      .map((s) => s.name);

    return [
      `### ${p.name} (${p.productCode})`,
      `- URL: ${SITE_CONFIG.url}/product/${p.slug}`,
      `- Price: GHS ${p.priceGHS}`,
      `- Category: ${p.category} · Style: ${p.style} · Collection: ${p.collectionName}`,
      `- Availability: ${inStock ? "In Stock" : "Out of Stock"}`,
      `- Physical Stores: ${storeNames.length > 0 ? storeNames.join(", ") : "Online only"}`,
      `- Colorways & Available Sizes: ${colorSummaries.join("; ")}`,
      `- Description: ${p.description}`,
    ].join("\n");
  });

  const sizeChartLines = [
    "| EU | US Women | US Men | UK | Foot Length (cm) |",
    "|---|---|---|---|---|",
    ...SITE_CONFIG.sizeChart.map(
      (row) => `| ${row.eu} | ${row.usWomen} | ${row.usMen} | ${row.uk} | ${row.cm} cm |`
    ),
  ];

  const faqSection = FAQ_ITEMS.map(
    (item) => `### ${item.question}\n${item.answer}`
  );

  const markdown = [
    `# ${SITE_CONFIG.name} — Complete Brand, Store & Product Reference`,
    "",
    `> ${SITE_CONFIG.tagline}`,
    "",
    `- Canonical URL: ${SITE_CONFIG.url}`,
    `- Payments Accepted: Paystack (MTN Mobile Money, Telecel Cash, AT Money, Visa, Mastercard)`,
    `- Currencies Displayed: GHS (Ghana Cedis), USD, GBP, EUR`,
    `- Ghana Delivery (Speedaf): Greater Accra GHS 40 (1–2 business days), Kumasi / Ashanti GHS 50 (2–3 business days), Other Ghana regions GHS 70 (2–4 business days), In-Store Pickup FREE (ready in 2–4 hours)`,
    `- International Shipping (DHL Express from Accra): West Africa GHS 350 (3–5 days), UK & Europe GHS 550 (4–6 days), North America GHS 650 (5–7 days), Rest of World GHS 750 (5–8 days)`,
    `- Returns & Exchanges: 14 calendar days on unworn slippers in original box and dust bag`,
    "",
    "## Physical Shops in Ghana",
    "",
    ...storeSection,
    "",
    "## EU / US / UK / CM Size Guide",
    "",
    ...sizeChartLines,
    "",
    `## Product Catalog (${products.length} models)`,
    "",
    ...(productSection.length > 0
      ? productSection
      : ["No products currently listed."]),
    "",
    "## Frequently Asked Questions",
    "",
    ...faqSection,
    "",
  ].join("\n");

  return new NextResponse(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
