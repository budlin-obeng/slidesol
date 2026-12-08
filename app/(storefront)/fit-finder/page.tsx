import React from "react";
import type { Metadata } from "next";
import { FootScanner } from "@/components/storefront/FootScanner";
import { SITE_CONFIG } from "@/lib/site-config";

const FIT_FINDER_DESCRIPTION =
  "Capture a photo of your foot with your camera or upload an image to calculate your exact SLIDESOL EU, US, and UK slipper size locally in your browser.";

export const metadata: Metadata = {
  title: "Foot Size Scanner",
  description: FIT_FINDER_DESCRIPTION,
  alternates: {
    canonical: "/fit-finder",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Foot Size Scanner | SLIDESOL",
    description: FIT_FINDER_DESCRIPTION,
    url: `${SITE_CONFIG.url}/fit-finder`,
    images: [
      {
        url: "/images/editorial/hero-poster.jpg",
        alt: "SLIDESOL Foot Size Scanner",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Foot Size Scanner | SLIDESOL",
    description: FIT_FINDER_DESCRIPTION,
    images: ["/images/editorial/hero-poster.jpg"],
  },
};

export default function FitFinderPage() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="border-b border-hairline pb-6 sm:pb-8">
        <p className="text-xs font-medium text-ink-muted">SLIDESOL Fit Studio</p>
        <h1 className="mt-2 font-serif text-4xl font-light text-espresso sm:text-5xl">
          Foot size scanner
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Capture your bare foot on an A4 sheet of paper or beside an ID/payment card to automatically calculate your foot length in centimeters and your exact SLIDESOL slipper size.
        </p>
      </div>

      <div className="mt-8 sm:mt-10">
        <FootScanner />
      </div>

      {/* Reference Size Conversion Table */}
      <section className="mt-16 border-t border-hairline pt-12">
        <p className="text-xs font-medium text-ink-muted">Reference chart</p>
        <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-normal text-espresso">
          EU, US, UK &amp; CM conversion
        </h2>

        <div className="mt-6 overflow-x-auto border border-hairline bg-studio p-5 sm:p-6">
          <table className="w-full min-w-[440px] border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-hairline text-ink-muted">
                <th className="py-2.5 pr-4 font-medium whitespace-nowrap">EU</th>
                <th className="py-2.5 pr-4 font-medium whitespace-nowrap">US Women</th>
                <th className="py-2.5 pr-4 font-medium whitespace-nowrap">US Men</th>
                <th className="py-2.5 pr-4 font-medium whitespace-nowrap">UK</th>
                <th className="py-2.5 font-medium whitespace-nowrap">Foot length (CM)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {SITE_CONFIG.sizeChart.map((row) => (
                <tr key={row.eu} className="hover:bg-beige/30">
                  <td className="py-2.5 pr-4 font-medium text-espresso">{row.eu}</td>
                  <td className="py-2.5 pr-4 text-ink-secondary">{row.usWomen}</td>
                  <td className="py-2.5 pr-4 text-ink-secondary">{row.usMen}</td>
                  <td className="py-2.5 pr-4 text-ink-secondary">{row.uk}</td>
                  <td className="py-2.5 text-espresso">{row.cm} cm</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
