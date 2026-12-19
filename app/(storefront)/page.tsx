import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { HeroVideo } from "@/components/storefront/HeroVideo";
import { ProductCard } from "@/components/storefront/ProductCard";
import { NewsletterSection } from "@/components/storefront/NewsletterSection";
import { ScrollReveal } from "@/components/storefront/ScrollReveal";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "SLIDESOL — Luxury Slippers & Lifestyle Slides in Ghana (Accra & Kumasi)",
  description: SITE_CONFIG.tagline,
  alternates: {
    canonical: "/",
  },
};

const HAS_HERO_VIDEO = false;
const FALLBACK_CATEGORY_IMAGE = "/images/products/sld-001-speaker.jpg";

const CATEGORY_ORDER: Array<"Women" | "Men" | "Unisex"> = [
  "Women",
  "Men",
  "Unisex",
];

export default async function HomePage() {
  const catalog = await getAllProductsSafe();
  if ("error" in catalog && Boolean((catalog as { error?: unknown }).error)) {
    throw new Error("Unable to load storefront catalog");
  }
  const { products } = catalog;

  // Show only real in-stock products from MongoDB so shoppers can buy straight away
  const availableProducts = products.filter((product) =>
    product.variants.some((variant) =>
      variant.sizes.some((size) => size.stock > 0)
    )
  );

  // Derive real categories present in live DB products with dynamic 3:4 studio thumbnails
  const liveCategories = CATEGORY_ORDER.map((category) => {
    const matching = availableProducts.filter((p) => {
      if (category === "Women" || category === "Men") {
        return p.category === category || p.category === "Unisex";
      }
      return p.category === category;
    });
    const exactMatches = availableProducts.filter(
      (p) => p.category === category
    );
    const representative = exactMatches[0] || matching[0];
    return {
      name: category,
      href: `/collections/${category.toLowerCase()}`,
      count: matching.length,
      hasExact: exactMatches.length > 0,
      image: representative?.images.speaker || FALLBACK_CATEGORY_IMAGE,
      imageAlt: representative
        ? `${representative.name} — ${category} slippers`
        : `${category} luxury slippers`,
    };
  }).filter((cat) => cat.hasExact);

  const featuredItemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "SLIDESOL Available Now — Luxury Slippers in Ghana",
    url: SITE_CONFIG.url,
    numberOfItems: availableProducts.length,
    itemListElement: availableProducts.slice(0, 12).map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.name,
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
      image: product.images.speaker.startsWith("http")
        ? product.images.speaker
        : `${SITE_CONFIG.url}${product.images.speaker}`,
    })),
  };

  return (
    <div className="min-w-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(featuredItemListJsonLd) }}
      />
      {/* 1. Hero */}
      <HeroVideo hasHeroVideo={HAS_HERO_VIDEO} />

      {/* 2. Available Now — Live In-Stock Products straight from MongoDB */}
      <section
        id="available-slippers"
        className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-24 lg:px-10"
      >
        <ScrollReveal>
          <div className="flex items-end justify-between gap-4 border-b border-hairline pb-4 sm:pb-6">
            <div className="min-w-0">
              <h2 className="font-serif text-2xl font-light text-espresso sm:text-4xl">
                Available now
              </h2>
              <p className="mt-1.5 sm:mt-2 text-xs sm:text-sm text-ink-secondary">
                Ready to ship.
              </p>
            </div>

            {products.length > 0 && (
              <Link
                href="/collections/all"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 text-xs sm:text-sm font-medium text-espresso hover:text-coffee transition-colors duration-150"
              >
                <span>View all</span>
                <ArrowRight size={15} strokeWidth={1.5} />
              </Link>
            )}
          </div>

          {availableProducts.length === 0 ? (
            <div className="mt-8 sm:mt-12 border border-hairline bg-studio px-6 py-14 sm:px-10 sm:py-20 text-center">
              <p className="font-serif text-2xl font-light text-espresso sm:text-3xl">
                New arrivals coming soon.
              </p>
              <p className="mt-3 text-sm text-ink-secondary">
                Check back shortly for our next drop.
              </p>
            </div>
          ) : (
            <div className="mt-6 sm:mt-12 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-14 lg:grid-cols-3">
              {availableProducts.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </ScrollReveal>
      </section>

      {/* 3. Shop by Category — Only rendered when live DB products exist */}
      {liveCategories.length > 0 && (
        <section className="border-t border-hairline bg-studio">
          <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-24 lg:px-10">
            <ScrollReveal>
              <div className="border-b border-hairline pb-4 sm:pb-6">
                <h2 className="font-serif text-2xl font-light text-espresso sm:text-4xl">
                  Shop by category
                </h2>
              </div>

              <div className="mt-6 sm:mt-10 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
                {liveCategories.map((cat) => (
                  <Link
                    key={cat.name}
                    href={cat.href}
                    className="group flex flex-col border border-hairline bg-alabaster hover:border-espresso transition-colors duration-150"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden border-b border-hairline bg-studio">
                      <Image
                        src={cat.image}
                        alt={cat.imageAlt}
                        fill
                        sizes="(max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3.5 py-3.5 sm:gap-4 sm:px-7 sm:py-6">
                      <div className="min-w-0">
                        <h3 className="font-serif text-lg font-normal text-espresso group-hover:text-coffee transition-colors duration-150 sm:text-3xl truncate">
                          {cat.name}
                        </h3>
                        <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-ink-muted tabular-nums">
                          {cat.count} {cat.count === 1 ? "pair" : "pairs"} available
                        </p>
                      </div>
                      <ArrowRight
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-ink-muted group-hover:text-espresso transition-colors duration-150"
                      />
                    </div>
                  </Link>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </section>
      )}

      {/* 4. Simple Brand Note */}
      <section className="border-t border-hairline bg-alabaster">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-24 lg:px-10">
          <ScrollReveal>
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
              <div className="relative aspect-[3/4] border border-hairline bg-beige lg:col-span-5">
                <Image
                  src="/images/editorial/atelier-story.jpg"
                  alt="Imported SLIDESOL leather slippers"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>

              <div className="space-y-6 lg:col-span-6 lg:col-start-7">
                <h2 className="font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
                  About SLIDESOL
                </h2>
                <p className="max-w-lg text-base leading-relaxed text-ink-secondary">
                  Imported luxury slippers, ready in Accra. Fast delivery in Ghana and worldwide.
                </p>
                <div className="pt-2">
                  <Link
                    href="/our-story"
                    className="inline-flex min-h-[44px] items-center gap-2 border border-espresso px-7 text-sm font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150"
                  >
                    <span>Our story</span>
                    <ArrowRight size={16} strokeWidth={1.5} />
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 5. Newsletter */}
      <NewsletterSection />
    </div>
  );
}
