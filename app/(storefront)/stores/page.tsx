import React from "react";
import type { Metadata } from "next";
import { MapPin, Clock, Phone, ExternalLink } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

const STORES_DESCRIPTION =
  "Visit SLIDESOL flagships and stockists in Accra and Kumasi for in-person slipper fittings, pickups, and Google/Apple Maps directions.";

export const metadata: Metadata = {
  title: "Store Locator",
  description: STORES_DESCRIPTION,
  alternates: {
    canonical: "/stores",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Store Locator | SLIDESOL",
    description: STORES_DESCRIPTION,
    url: `${SITE_CONFIG.url}/stores`,
    images: [
      {
        url: "/images/editorial/atelier-story.jpg",
        alt: "SLIDESOL Flagship Boutiques in Accra and Kumasi",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Store Locator | SLIDESOL",
    description: STORES_DESCRIPTION,
    images: ["/images/editorial/atelier-story.jpg"],
  },
};

export default function StoresPage() {
  const storesJsonLd = {
    "@context": "https://schema.org",
    "@graph": SITE_CONFIG.stores.map((store) => ({
      "@type": ["ShoeStore", "LocalBusiness"],
      "@id": `${SITE_CONFIG.url}/stores#${store.id}`,
      name: store.name,
      url: `${SITE_CONFIG.url}/stores`,
      image: `${SITE_CONFIG.url}/images/editorial/atelier-story.jpg`,
      openingHours: store.hours,
      telephone: store.phone,
      priceRange: "GHS",
      parentOrganization: {
        "@type": "Organization",
        name: SITE_CONFIG.name,
        url: SITE_CONFIG.url,
      },
      address: {
        "@type": "PostalAddress",
        streetAddress: store.address,
        addressLocality: store.city,
        addressRegion: store.region,
        postalCode: store.ghanaPostGps,
        addressCountry: "GH",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: store.coordinates.lat,
        longitude: store.coordinates.lng,
      },
    })),
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(storesJsonLd) }}
      />
      <div className="border-b border-hairline pb-8">
        <p className="text-xs font-medium text-ink-muted">Visit us in Ghana</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Stores
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-secondary">
          Try on slippers in person at our Accra and Kumasi shops. Walk-ins are welcome.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:gap-8 md:grid-cols-2">
        {SITE_CONFIG.stores.map((store) => {
          const { lat, lng } = store.coordinates;
          const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
          const appleMapsUrl = `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(store.name)}`;
          const embedMapUrl = `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;
          const telHref = `tel:${store.phone.replace(/[^+\d]/g, "")}`;

          return (
            <article
              key={store.id}
              className="flex flex-col justify-between border border-hairline bg-studio overflow-hidden"
            >
              <div>
                <div className="relative aspect-[16/10] w-full border-b border-hairline bg-cream">
                  <iframe
                    src={embedMapUrl}
                    title={`${store.name} map location`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="h-full w-full border-0"
                    allowFullScreen
                  />
                </div>

                <div className="p-5 sm:p-7 pb-0 sm:pb-0">
                  <p className="text-xs font-medium text-coffee">
                    {store.city} · {store.region}
                  </p>
                  <h2 className="mt-2 font-serif text-2xl font-normal text-espresso">
                    {store.name}
                  </h2>

                  <div className="mt-5 space-y-3 text-xs text-ink-secondary">
                    <p className="flex items-start gap-2.5">
                      <MapPin
                        size={16}
                        strokeWidth={1.5}
                        className="mt-0.5 text-ink-muted shrink-0"
                      />
                      <span>
                        {store.address}
                        <br />
                        <span className="text-ink-muted tabular-nums">
                          Plus Code: {store.plusCode} · GhanaPost GPS: {store.ghanaPostGps}
                        </span>
                        <br />
                        <span className="text-ink-muted tabular-nums">
                          Coordinates: {lat.toFixed(6)}, {lng.toFixed(6)}
                        </span>
                      </span>
                    </p>
                    <p className="flex items-start gap-2.5">
                      <Clock
                        size={16}
                        strokeWidth={1.5}
                        className="mt-0.5 text-ink-muted shrink-0"
                      />
                      <span className="tabular-nums">{store.hours}</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Phone
                        size={16}
                        strokeWidth={1.5}
                        className="text-ink-muted shrink-0"
                      />
                      <a
                        href={telHref}
                        className="inline-flex min-h-[44px] lg:min-h-0 items-center tabular-nums text-espresso hover:text-coffee underline underline-offset-4"
                      >
                        {store.phone}
                      </a>
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-4 border-t border-hairline mx-5 mb-5 pt-4 sm:mx-7 sm:mb-7">
                <div>
                  <p className="text-[11px] font-medium text-ink-muted mb-2">
                    Available in store
                  </p>
                  <ul className="space-y-1 text-xs text-espresso">
                    {store.services.map((service) => (
                      <li key={service}>· {service}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-3 border-t border-hairline pt-3 text-xs font-medium">
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-espresso hover:text-coffee underline underline-offset-4"
                  >
                    <span>Google Maps</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                  <a
                    href={appleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-ink-secondary hover:text-espresso underline underline-offset-4"
                  >
                    <span>Apple Maps</span>
                    <ExternalLink size={16} strokeWidth={1.5} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
