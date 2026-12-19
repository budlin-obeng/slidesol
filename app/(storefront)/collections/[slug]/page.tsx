import React, { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CatalogClient } from "@/components/storefront/CatalogClient";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { COLLECTION_METADATA, getCollectionCopy } from "@/lib/collections";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

export const revalidate = 300;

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
  const copy = getCollectionCopy(slug);
  const canonicalPath = `/collections/${encodeURIComponent(slug)}`;

  return {
    title: copy.title,
    description: copy.subtitle,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      siteName: "SLIDESOL",
      title: `${copy.title} | SLIDESOL`,
      description: copy.subtitle,
      url: `${SITE_CONFIG.url}${canonicalPath}`,
      images: [
        {
          url: "/images/editorial/campaign-banner.jpg",
          alt: `${copy.title} — SLIDESOL`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${copy.title} | SLIDESOL`,
      description: copy.subtitle,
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
  const copy = getCollectionCopy(slug);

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
        name: copy.title,
        item: `${SITE_CONFIG.url}/collections/${encodeURIComponent(slug)}`,
      },
    ],
  };

  const collectionItemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${copy.title} | SLIDESOL`,
    description: copy.subtitle,
    url: `${SITE_CONFIG.url}/collections/${encodeURIComponent(slug)}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: initialProducts.length,
      itemListElement: initialProducts.slice(0, 24).map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: product.name,
        url: `${SITE_CONFIG.url}/product/${product.slug}`,
        image: product.images.speaker.startsWith("http")
          ? product.images.speaker
          : `${SITE_CONFIG.url}${product.images.speaker}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionItemListJsonLd) }}
      />
      <Suspense
        fallback={
          <div className="mx-auto max-w-[1440px] px-6 pt-28 pb-20 text-sm text-ink-secondary sm:px-8 lg:px-10">
            Loading...
          </div>
        }
      >
        <CatalogClient
          key={slug}
          initialProducts={initialProducts}
          title={copy.title}
          subtitle={copy.subtitle}
        />
      </Suspense>
    </>
  );
}
