import React from "react";
import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Camera } from "lucide-react";
import { HeroVideo } from "@/components/storefront/HeroVideo";
import { ProductCard } from "@/components/storefront/ProductCard";
import { NewsletterSection } from "@/components/storefront/NewsletterSection";
import { ScrollReveal } from "@/components/storefront/ScrollReveal";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { SITE_CONFIG } from "@/lib/site-config";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { products } = await getAllProductsSafe();
  const hasHeroVideo = fs.existsSync(
    path.join(process.cwd(), "public", "videos", "hero.mp4")
  );

  const newArrivals = products.filter((p) => p.flags.isNewArrival).slice(0, 4);
  const bestSellers = products.filter((p) => p.flags.isBestSeller).slice(0, 4);
  const socialStrip = products.slice(0, 6);

  return (
    <div className="min-w-0">
      {/* 1. Full-Screen Luxury Hero Carousel with Campaign Video + Poster Fallback */}
      <HeroVideo hasHeroVideo={hasHeroVideo} />

      {/* 2. Campaign Editorial Banner + New Arrivals Grid */}
      <section className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-28">
        <ScrollReveal>
          <div className="grid grid-cols-1 border border-hairline bg-beige/40 lg:grid-cols-12">
            <div className="relative aspect-[16/10] sm:aspect-[16/9] lg:col-span-7 lg:aspect-auto lg:min-h-[440px] overflow-hidden">
              <Image
                src="/images/editorial/campaign-banner.jpg"
                alt="SLIDESOL Harmattan Resort leather and suede slippers on travertine plinth"
                fill
                sizes="(max-width: 1024px) 100vw, 58vw"
                className="object-cover"
              />
            </div>
            <div className="flex flex-col justify-center p-5 sm:p-8 lg:col-span-5 lg:p-14">
              <p className="text-xs font-medium text-ink-muted">Seasonal campaign</p>
              <h2 className="mt-3 font-serif text-2xl font-normal leading-tight text-espresso sm:text-3xl lg:text-4xl">
                The Harmattan &amp; Atelier Core Study
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
                Six architectural slipper forms cut in coffee brown calfskin, brushed dusty suede, and sculpted soft beige platforms. Built with breathable leather linings tailored for coastal warmth.
              </p>
              <div className="mt-6 sm:mt-8">
                <Link
                  href="/collections/harmattan-resort"
                  className="inline-flex min-h-[44px] items-center gap-2 border-b border-espresso pb-1.5 text-sm font-medium text-espresso hover:text-coffee hover:border-coffee transition-colors duration-150"
                >
                  <span>Discover the edit</span>
                  <ArrowRight size={16} strokeWidth={1.5} />
                </Link>
              </div>
            </div>
          </div>
        </ScrollReveal>

        {/* New Arrivals */}
        <ScrollReveal className="mt-16 sm:mt-20 lg:mt-24">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-4 sm:pb-5">
            <div>
              <p className="text-xs font-medium text-ink-muted">Latest imported arrivals</p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
                New arrivals
              </h2>
            </div>
            <Link
              href="/collections/new-in"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-espresso hover:text-coffee transition-colors duration-150"
            >
              <span>View all new arrivals</span>
              <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4">
            {(newArrivals.length > 0 ? newArrivals : products.slice(0, 4)).map(
              (product) => (
                <ProductCard key={product.productCode} product={product} />
              )
            )}
          </div>
        </ScrollReveal>
      </section>

      {/* 3. Featured Collections Showcase */}
      <section className="border-t border-hairline bg-studio">
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-24">
          <ScrollReveal>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-4 sm:pb-5">
              <div>
                <p className="text-xs font-medium text-ink-muted">Signature capsules</p>
                <h2 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
                  Featured collections
                </h2>
              </div>
              <Link
                href="/collections/all"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-espresso hover:text-coffee transition-colors duration-150"
              >
                <span>Explore full archive</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </Link>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
              {[
                {
                  tag: "01 · Permanent edit",
                  title: "Atelier Core",
                  description:
                    "Full-grain calfskin and woven espresso slippers selected for year-round structure.",
                  href: "/collections/atelier-core",
                  image: "/images/products/sld-001-speaker.jpg",
                },
                {
                  tag: "02 · Sun-warmed edit",
                  title: "Harmattan Resort",
                  description:
                    "Brushed dusty suede cross-straps and sculpted warm sand slides built for coastal ease.",
                  href: "/collections/harmattan-resort",
                  image: "/images/products/sld-002-speaker.jpg",
                },
                {
                  tag: "03 · Architectural height",
                  title: "Coastal Edit",
                  description:
                    "Padded soft beige nappa straps mounted on 35mm featherweight matte platforms.",
                  href: "/collections/coastal-edit",
                  image: "/images/products/sld-004-speaker.jpg",
                },
              ].map((col) => (
                <Link
                  key={col.title}
                  href={col.href}
                  className="group flex flex-col border border-hairline bg-alabaster overflow-hidden"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-studio">
                    <Image
                      src={col.image}
                      alt={`${col.title} collection`}
                      fill
                      sizes="(max-width: 768px) 100vw, 33vw"
                      className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <p className="text-[11px] font-medium tracking-wider text-ink-muted tabular-nums">
                        {col.tag}
                      </p>
                      <h3 className="mt-1.5 font-serif text-2xl font-normal text-espresso group-hover:text-coffee transition-colors duration-150">
                        {col.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {col.description}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-espresso">
                      <span>Explore collection</span>
                      <ArrowRight size={16} strokeWidth={1.5} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 4. Best Sellers Showcase + Shop by Category */}
      <section className="border-t border-hairline bg-beige/30">
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-28">
          <ScrollReveal>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-4 sm:pb-5">
              <div>
                <p className="text-xs font-medium text-ink-muted">Most requested silhouettes</p>
                <h2 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
                  Best sellers
                </h2>
              </div>
              <Link
                href="/collections/best-sellers"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-espresso hover:text-coffee transition-colors duration-150"
              >
                <span>Shop best sellers</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </Link>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4">
              {(bestSellers.length > 0 ? bestSellers : products.slice(0, 4)).map(
                (product) => (
                  <ProductCard key={product.productCode} product={product} />
                )
              )}
            </div>
          </ScrollReveal>

          {/* Shop by Category */}
          <ScrollReveal className="mt-16 sm:mt-20 lg:mt-24">
            <div className="border-b border-hairline pb-4 sm:pb-5">
              <p className="text-xs font-medium text-ink-muted">Curated entry points</p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
                Shop by category
              </h2>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-6 sm:grid-cols-3">
              {[
                {
                  title: "Women",
                  note: "Sculpted platforms & brushed suede cross-straps",
                  href: "/collections/women",
                  image: "/images/products/sld-004-speaker.jpg",
                },
                {
                  title: "Men",
                  note: "Hand-woven espresso leather & saddle mules",
                  href: "/collections/men",
                  image: "/images/products/sld-003-speaker.jpg",
                },
                {
                  title: "Collections",
                  note: "Atelier Core, Harmattan Resort & Coastal Edit",
                  href: "/collections/all",
                  image: "/images/products/sld-001-speaker.jpg",
                },
              ].map((cat) => (
                <Link
                  key={cat.title}
                  href={cat.href}
                  className="group block border border-hairline bg-studio overflow-hidden"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-studio">
                    <Image
                      src={cat.image}
                      alt={`SLIDESOL ${cat.title} luxury slippers`}
                      fill
                      sizes="(max-width: 640px) 100vw, 33vw"
                      className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-hairline bg-alabaster px-5 py-4 sm:px-6 sm:py-5">
                    <div className="min-w-0">
                      <h3 className="font-serif text-xl sm:text-2xl font-normal text-espresso group-hover:text-coffee transition-colors duration-150">
                        {cat.title}
                      </h3>
                      <p className="mt-1 text-xs text-ink-secondary">{cat.note}</p>
                    </div>
                    <ArrowRight
                      size={18}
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

      {/* 5. Promotional Campaign & Fit Studio Strip */}
      <section className="border-t border-hairline bg-espresso text-alabaster">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:items-center">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-beige/80">
                Client privileges · My SLIDESOL
              </p>
              <h2 className="font-serif text-3xl font-light text-alabaster sm:text-4xl tabular-nums">
                10% birthday gift &amp; private seasonal drops
              </h2>
              <p className="max-w-lg text-sm leading-relaxed text-beige/85">
                Register your birthday inside My SLIDESOL to claim a personal 10% code during your birthday month, or scan your foot with our camera Fit Studio before you order.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <Link
                href="/account"
                className="inline-flex h-12 items-center justify-center bg-alabaster px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150"
              >
                Join My SLIDESOL
              </Link>
              <Link
                href="/fit-finder"
                className="inline-flex h-12 items-center justify-center gap-2 border border-alabaster/60 px-6 text-sm font-medium text-alabaster hover:bg-alabaster/10 transition-colors duration-150"
              >
                <Camera size={16} strokeWidth={1.5} />
                <span>Scan foot size</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Lifestyle Editorial Split-Screen + Our Story Brand Manifesto */}
      <section className="border-t border-hairline bg-alabaster">
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-28">
          <ScrollReveal>
            <div className="grid grid-cols-1 gap-8 sm:gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
              <div className="relative aspect-[3/4] border border-hairline bg-beige lg:col-span-5">
                <Image
                  src="/images/editorial/atelier-story.jpg"
                  alt="International partner craftsmanship behind imported SLIDESOL leather slippers"
                  fill
                  sizes="(max-width: 1024px) 100vw, 42vw"
                  className="object-cover"
                />
              </div>

              <div className="lg:col-span-6 lg:col-start-7 space-y-5 sm:space-y-6">
                <p className="text-xs font-medium text-ink-muted">Our story</p>
                <h2 className="font-serif text-3xl font-light leading-[1.12] text-espresso sm:text-4xl lg:text-5xl">
                  Imported craft, curated for warm ground
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-ink-secondary">
                  SLIDESOL curates and imports luxury slippers from specialist international footwear workshops — chosen specifically for material honesty, breathable leather linings, and poised everyday proportion.
                </p>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Every shipment is inspected and cataloged at our Accra fulfillment hub so you receive authentic imported leather, brushed suede, and sculpted resort slides with swift Speedaf delivery across Ghana or DHL Express worldwide.
                </p>

                <div className="grid grid-cols-2 gap-5 border-t border-hairline pt-6 sm:grid-cols-3 sm:gap-6">
                  <div>
                    <p className="font-serif text-xl sm:text-2xl text-espresso tabular-nums">1–2 days</p>
                    <p className="mt-1 text-xs text-ink-muted">Speedaf Accra dispatch</p>
                  </div>
                  <div>
                    <p className="font-serif text-xl sm:text-2xl text-espresso tabular-nums">4–7 days</p>
                    <p className="mt-1 text-xs text-ink-muted">DHL worldwide express</p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="font-serif text-xl sm:text-2xl text-espresso tabular-nums">10 stages</p>
                    <p className="mt-1 text-xs text-ink-muted">Live order tracking</p>
                  </div>
                </div>

                <div className="pt-2">
                  <Link
                    href="/our-story"
                    className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150"
                  >
                    Read our manifesto
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 7. Verified Customer Reviews */}
      <section className="border-t border-hairline bg-alabaster">
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10 lg:py-24">
          <ScrollReveal>
            <div className="border-b border-hairline pb-4 sm:pb-5">
              <p className="text-xs font-medium text-ink-muted">Verified client notes</p>
              <h2 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl lg:text-4xl">
                Worn across Accra and beyond
              </h2>
            </div>

            <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
              {SITE_CONFIG.reviews.map((review) => (
                <article
                  key={review.id}
                  className="flex flex-col justify-between border border-hairline bg-studio p-5 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-hairline pb-3">
                      <span className="text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase tabular-nums">
                        {review.productCode}
                      </span>
                      <span className="text-xs text-coffee">Verified purchase</span>
                    </div>
                    <p className="mt-5 text-sm leading-relaxed text-espresso">
                      &ldquo;{review.quote}&rdquo;
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-hairline">
                    <p className="text-sm font-medium text-espresso">{review.author}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {review.location} · {review.productName}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 8. Newsletter */}
      <NewsletterSection />

      {/* 9. Instagram / TikTok Social Gallery Strip */}
      <section className="border-t border-hairline bg-alabaster">
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Community &amp; studio archive</p>
              <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-normal text-espresso">
                Follow {SITE_CONFIG.social.instagramHandle}
              </h2>
            </div>
            <div className="flex items-center gap-6 text-sm text-ink-secondary">
              <a
                href={SITE_CONFIG.social.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center hover:text-espresso transition-colors duration-150"
              >
                Instagram
              </a>
              <a
                href={SITE_CONFIG.social.tiktok}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center hover:text-espresso transition-colors duration-150"
              >
                TikTok
              </a>
            </div>
          </div>

          <div className="mt-6 sm:mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {socialStrip.map((item) => (
              <Link
                key={item.productCode}
                href={`/product/${item.slug}`}
                className="group relative aspect-[3/4] overflow-hidden border border-hairline bg-studio"
              >
                <Image
                  src={item.images.top}
                  alt={`${item.name} overhead studio view`}
                  fill
                  sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
                  className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                />
                <span className="absolute bottom-2 left-2 bg-alabaster/90 px-2 py-0.5 text-[10px] font-medium tracking-wider text-espresso uppercase tabular-nums">
                  {item.productCode}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
