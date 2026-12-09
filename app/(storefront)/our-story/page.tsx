import React from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";

const OUR_STORY_DESCRIPTION =
  "How SLIDESOL curates and imports luxury leather, suede, and sculpted slippers for clients across Ghana and worldwide.";

export const metadata: Metadata = {
  title: "Our Story",
  description: OUR_STORY_DESCRIPTION,
  alternates: {
    canonical: "/our-story",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Our Story | SLIDESOL",
    description: OUR_STORY_DESCRIPTION,
    url: `${SITE_CONFIG.url}/our-story`,
    images: [
      {
        url: "/images/editorial/atelier-story.jpg",
        alt: "SLIDESOL Luxury Slipper Craftsmanship",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Our Story | SLIDESOL",
    description: OUR_STORY_DESCRIPTION,
    images: ["/images/editorial/atelier-story.jpg"],
  },
};

export default function OurStoryPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="max-w-2xl">
        <p className="text-xs font-medium text-ink-muted">Our story</p>
        <h1 className="mt-3 font-serif text-4xl font-light leading-[1.1] text-espresso sm:text-5xl lg:text-6xl">
          Imported luxury slippers, ready in Accra
        </h1>
        <p className="mt-6 text-base leading-relaxed text-ink-secondary">
          SLIDESOL brings imported leather and suede slippers directly to Ghana and worldwide. Every pair is chosen for comfort, clean design, and lasting wear.
        </p>
      </div>

      <div className="mt-14 grid grid-cols-1 gap-10 border-t border-hairline pt-14 lg:grid-cols-12 lg:gap-14">
        <div className="relative aspect-[3/4] w-full lg:max-w-[calc((100svh-7.5rem)*0.75)] border border-hairline bg-beige lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
          <Image
            src="/images/editorial/atelier-story.jpg"
            alt="Imported SLIDESOL leather slippers"
            fill
            sizes="(max-width: 1024px) 100vw, 42vw"
            className="object-cover"
          />
        </div>

        <div className="space-y-10 lg:col-span-6 lg:col-start-7">
          {[
            {
              code: "01",
              heading: "Real leather and suede",
              body: "We choose soft imported calfskin and suede in warm earth tones. They stay cool and break in naturally.",
            },
            {
              code: "02",
              heading: "Built for daily comfort",
              body: "Each slipper has a cushioned footbed and sturdy grip sole for easy all-day wear.",
            },
            {
              code: "03",
              heading: "Ready in Accra",
              body: "All pairs are checked and stocked in Accra. We ship fast across Ghana via Speedaf and worldwide via DHL.",
            },
          ].map((pillar) => (
            <div key={pillar.code} className="border-t border-hairline pt-6">
              <span className="text-xs font-medium tracking-wider text-ink-muted tabular-nums">
                {pillar.code}
              </span>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-normal text-espresso">
                {pillar.heading}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                {pillar.body}
              </p>
            </div>
          ))}

          <div className="pt-4">
            <Link
              href="/collections/all"
              className="inline-flex h-12 w-full sm:w-auto items-center justify-center bg-espresso px-8 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
            >
              Shop slippers
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
