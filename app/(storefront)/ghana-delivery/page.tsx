import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Truck, MapPin, ShieldCheck, Globe } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

const GHANA_DELIVERY_DESCRIPTION =
  "Nationwide luxury slipper delivery across Accra, Kumasi, and all 16 regions of Ghana via Speedaf with GhanaPost GPS support and Paystack MoMo checkout.";

export const metadata: Metadata = {
  title: "Ghana & Accra Delivery Information",
  description: GHANA_DELIVERY_DESCRIPTION,
  alternates: {
    canonical: "/ghana-delivery",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Ghana & Accra Delivery Information | SLIDESOL",
    description: GHANA_DELIVERY_DESCRIPTION,
    url: `${SITE_CONFIG.url}/ghana-delivery`,
    images: [
      {
        url: "/images/editorial/campaign-banner.jpg",
        alt: "SLIDESOL Ghana & International Delivery",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ghana & Accra Delivery Information | SLIDESOL",
    description: GHANA_DELIVERY_DESCRIPTION,
    images: ["/images/editorial/campaign-banner.jpg"],
  },
};

export default function GhanaDeliveryPage() {
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_CONFIG.url },
      {
        "@type": "ListItem",
        position: 2,
        name: "Ghana Delivery",
        item: `${SITE_CONFIG.url}/ghana-delivery`,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />

      <div className="border-b border-hairline pb-6 sm:pb-8">
        <p className="text-xs font-medium text-ink-muted">Nationwide fulfillment</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Ghana &amp; international delivery
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary tabular-nums">
          All imported SLIDESOL slippers are stocked in Accra and dispatched swiftly across all 16 regions of Ghana via Speedaf, and worldwide via DHL Express.
        </p>
      </div>

      {/* Ghana Speedaf Flat-Rate Table */}
      <section className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
        {[
          {
            zone: "Greater Accra",
            rate: "GHS 40",
            eta: "1–2 business days",
            note: "Osu, East Legon, Cantonments, Airport Residential, Tema, Spintex, Madina, and surrounding districts.",
          },
          {
            zone: "Kumasi / Ashanti",
            rate: "GHS 50",
            eta: "2–3 business days",
            note: "Nhyiaeso, Ahodwo, Adum, KNUST, Santasi, and Ashanti regional deliveries via Speedaf.",
          },
          {
            zone: "All other regions",
            rate: "GHS 70",
            eta: "2–4 business days",
            note: "Takoradi, Cape Coast, Tamale, Koforidua, Ho, Sunyani, Bolgatanga, Wa, and nationwide hubs.",
          },
        ].map((tier) => (
          <div key={tier.zone} className="border border-hairline bg-studio p-6">
            <div className="flex items-baseline justify-between border-b border-hairline pb-3">
              <h2 className="font-serif text-2xl font-normal text-espresso">
                {tier.zone}
              </h2>
              <span className="text-sm font-medium text-coffee tabular-nums">
                {tier.rate}
              </span>
            </div>
            <p className="mt-3 text-xs font-medium text-espresso tabular-nums">{tier.eta}</p>
            <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
              {tier.note}
            </p>
          </div>
        ))}
      </section>

      {/* Practical Ghana Checkout & International Info */}
      <section className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="border border-hairline bg-beige/40 p-6 sm:p-8 space-y-3">
          <MapPin size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="font-serif text-2xl text-espresso">
            Landmark &amp; GhanaPost GPS friendly
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary tabular-nums">
            No postal code is required for Ghana orders. Simply select your Region, enter your City/Area, and add a nearby landmark or GhanaPost GPS digital address (e.g. GD-112-8410) plus your WhatsApp number so your Speedaf rider reaches your gate smoothly.
          </p>
        </div>

        <div className="border border-hairline bg-beige/40 p-6 sm:p-8 space-y-3">
          <ShieldCheck size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="font-serif text-2xl text-espresso">
            Paystack Ghana cedis checkout
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary tabular-nums">
            Pay directly in GHS using MTN Mobile Money (MoMo), Telecel Cash, AT Money, Visa, or Mastercard via Paystack. Every confirmed order enters our unified 10-stage SLIDESOL tracking timeline immediately.
          </p>
        </div>

        <div className="border border-hairline bg-studio p-6 sm:p-8 space-y-3">
          <Globe size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="font-serif text-2xl text-espresso">
            DHL worldwide express
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary tabular-nums">
            Shipping outside Ghana? DHL Express delivers from Accra to West Africa (GHS 350), UK &amp; Europe (GHS 550), North America (GHS 650), and Rest of World (GHS 750) in 3–8 business days. Destination customs duties, if applicable, are handled directly by DHL.
          </p>
        </div>

        <div className="border border-hairline bg-studio p-6 sm:p-8 space-y-3">
          <Truck size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="font-serif text-2xl text-espresso tabular-nums">
            10-stage unified order tracking
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Follow every step from Order Confirmed through Packed, Shipped, In Transit, Out for Delivery, and Delivered directly on SLIDESOL without leaving our site.
          </p>
          <div className="pt-2 flex flex-wrap gap-4 text-xs font-medium">
            <Link href="/track" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee transition-colors duration-150">
              Track your order
            </Link>
            <Link href="/collections/all" className="inline-flex min-h-[44px] items-center text-coffee hover:underline">
              Browse slippers
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
