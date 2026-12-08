import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogClient } from "@/components/storefront/CatalogClient";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { COLLECTION_METADATA } from "@/lib/seed-data";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (!(slug in COLLECTION_METADATA)) {
    return {
      title: "Not found",
      robots: { index: false, follow: false },
    };
  }
  const meta = COLLECTION_METADATA[slug];
  const canonicalPath = `/collections/${encodeURIComponent(slug)}`;

  return {
    title: meta.title,
    description: meta.subtitle,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      siteName: "SLIDESOL",
      title: `${meta.title} | SLIDESOL`,
      description: meta.subtitle,
      url: `${SITE_CONFIG.url}${canonicalPath}`,
      images: [
        {
          url: "/images/editorial/campaign-banner.jpg",
          alt: `${meta.title} — SLIDESOL`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${meta.title} | SLIDESOL`,
      description: meta.subtitle,
      images: ["/images/editorial/campaign-banner.jpg"],
    },
  };
}

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!(slug in COLLECTION_METADATA)) {
    notFound();
  }

  const { products } = await getAllProductsSafe();
  const meta = COLLECTION_METADATA[slug];

  const initialProducts = products.filter((p) => {
    if (meta.filterType === "new") return p.flags.isNewArrival;
    if (meta.filterType === "bestsellers") return p.flags.isBestSeller;
    if (meta.filterType === "category" && meta.value) {
      if (meta.value === "Women" || meta.value === "Men") {
        return p.category === meta.value || p.category === "Unisex";
      }
      return p.category === meta.value;
    }
    if (meta.filterType === "collection" && meta.value) {
      return p.collectionName.toLowerCase() === meta.value.toLowerCase();
    }
    return true;
  });

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_CONFIG.url },
      {
        "@type": "ListItem",
        position: 2,
        name: meta.title,
        item: `${SITE_CONFIG.url}/collections/${encodeURIComponent(slug)}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1440px] px-4 pt-28 pb-20 text-sm text-ink-secondary sm:px-6 lg:px-10">
            Loading collection...
          </div>
        }
      >
        <CatalogClient
          key={slug}
          initialProducts={initialProducts}
          title={meta.title}
          subtitle={meta.subtitle}
        />
      </Suspense>
    </>
  );
}
