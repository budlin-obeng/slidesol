import { NextResponse } from "next/server";
import { SITE_CONFIG } from "@/lib/site-config";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { COLLECTION_METADATA } from "@/lib/collections";

export const revalidate = 300;

export async function GET() {
  const { products } = await getAllProductsSafe();
  const inStockProducts = products.filter((p) =>
    p.variants.some((v) => v.sizes.some((s) => s.stock > 0))
  );

  const storeLines = SITE_CONFIG.stores.map(
    (s) =>
      `- **${s.name}** (${s.city}, ${s.region}, ${s.country}): ${s.address} · Plus Code: \`${s.plusCode}\` · GhanaPost GPS: \`${s.ghanaPostGps}\` · Coordinates: \`${s.coordinates.lat}, ${s.coordinates.lng}\` · Hours: ${s.hours} · Phone: ${s.phone}`
  );

  const collectionLines = Object.entries(COLLECTION_METADATA).map(
    ([slug, meta]) =>
      `- [${meta.title}](${SITE_CONFIG.url}/collections/${slug}): ${meta.subtitle}`
  );

  const featuredProducts = inStockProducts.slice(0, 15).map((p) => {
    const colors = p.variants.map((v) => v.colorName).join(", ");
    const storeNames = SITE_CONFIG.stores
      .filter((s) => (p.availableStores ?? []).includes(s.id))
      .map((s) => s.city)
      .join(" & ");
    return `- [${p.name} (${p.productCode})](${SITE_CONFIG.url}/product/${p.slug}) — GHS ${p.priceGHS} · ${p.category} · Colors: ${colors} · In stores: ${storeNames || "Online only"}`;
  });

  const markdown = [
    `# ${SITE_CONFIG.name}`,
    "",
    `> ${SITE_CONFIG.tagline}`,
    "",
    `${SITE_CONFIG.name} (${SITE_CONFIG.url}) is a Ghanaian luxury slipper and lifestyle slide brand operating physical boutiques in **Accra** and **Kumasi**, with nationwide Ghana delivery via **Speedaf** (GHS 40 Greater Accra, GHS 50 Ashanti/Kumasi, GHS 70 other regions), free in-store pickup, worldwide shipping via **DHL Express**, and local payments via **Paystack** (MTN Mobile Money, Telecel Cash, AT Money, Visa, Mastercard).`,
    "",
    "## Key Pages",
    `- [Homepage](${SITE_CONFIG.url}/): Live in-stock luxury slippers and curated collections`,
    `- [All Slippers](${SITE_CONFIG.url}/collections/all): Full catalog with size, color, price, and category filters`,
    `- [Store Locator (Accra & Kumasi)](${SITE_CONFIG.url}/stores): Physical store addresses, GPS coordinates, and Google/Apple Maps directions`,
    `- [Foot Size Scanner & Fit Finder](${SITE_CONFIG.url}/fit-finder): Browser-based EU 37–45 foot measurement tool`,
    `- [Ghana & International Delivery](${SITE_CONFIG.url}/ghana-delivery): Speedaf Ghana flat rates and DHL international shipping zones`,
    `- [Frequently Asked Questions](${SITE_CONFIG.url}/faq): Shipping, Mobile Money payments, sizing, and 14-day returns`,
    `- [Our Story](${SITE_CONFIG.url}/our-story): About SLIDESOL`,
    `- [Client Services](${SITE_CONFIG.url}/client-services): WhatsApp, phone, and email support`,
    `- [Complete AI Reference (llms-full.txt)](${SITE_CONFIG.url}/llms-full.txt): Full catalog, size chart, shipping rates, and FAQs`,
    "",
    "## Physical Stores in Ghana",
    ...storeLines,
    "",
    "## Collections",
    ...collectionLines,
    "",
    `## Currently In Stock (${inStockProducts.length} models)`,
    ...(featuredProducts.length > 0
      ? featuredProducts
      : ["- Catalog is updated live at " + `${SITE_CONFIG.url}/collections/all`]),
    "",
    "## Contact",
    `- Website: ${SITE_CONFIG.url}`,
    `- Email: ${SITE_CONFIG.contact.email}`,
    `- Phone: ${SITE_CONFIG.contact.phone}`,
    `- WhatsApp: ${SITE_CONFIG.contact.whatsappDisplay}`,
    `- Instagram: ${SITE_CONFIG.social.instagram}`,
    `- TikTok: ${SITE_CONFIG.social.tiktok}`,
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
