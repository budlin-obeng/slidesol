import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { FaqClient } from "@/components/storefront/FaqClient";
import { FAQ_ITEMS } from "@/lib/faq-data";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

const FAQ_DESCRIPTION =
  "Answers to common questions about SLIDESOL Ghana Speedaf delivery, DHL international shipping, Paystack Mobile Money payments, sizing, and 14-day returns.";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: FAQ_DESCRIPTION,
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Frequently Asked Questions | SLIDESOL",
    description: FAQ_DESCRIPTION,
    url: `${SITE_CONFIG.url}/faq`,
    images: [
      {
        url: "/images/editorial/hero-poster.jpg",
        alt: "SLIDESOL Frequently Asked Questions",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Frequently Asked Questions | SLIDESOL",
    description: FAQ_DESCRIPTION,
    images: ["/images/editorial/hero-poster.jpg"],
  },
};

export default function FaqPage() {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_CONFIG.url },
      {
        "@type": "ListItem",
        position: 2,
        name: "FAQ",
        item: `${SITE_CONFIG.url}/faq`,
      },
    ],
  };

  return (
    <div className="mx-auto max-w-[1040px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />

      <div className="border-b border-hairline pb-6 sm:pb-8">
        <p className="text-xs font-medium text-ink-muted">Client services</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Frequently asked questions
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary">
          Clear answers on Speedaf Ghana delivery, DHL international express, Paystack payments, slipper sizing, and returns.
        </p>
      </div>

      <div className="mt-8">
        <FaqClient />
      </div>

      <div className="mt-12 flex flex-col gap-4 border border-hairline bg-beige/40 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-serif text-xl text-espresso">Still have a question?</p>
          <p className="mt-1 text-xs text-ink-secondary">
            Reach our Accra client desk via WhatsApp, phone, or email.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/client-services"
            className="inline-flex h-11 items-center justify-center bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
          >
            Contact client services
          </Link>
          <Link
            href="/fit-finder"
            className="inline-flex h-11 items-center justify-center border border-espresso bg-studio px-6 text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150"
          >
            Open foot scanner
          </Link>
        </div>
      </div>
    </div>
  );
}
