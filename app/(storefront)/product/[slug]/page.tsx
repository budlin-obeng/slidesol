import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";
import { getAllProductsSafe, getProductBySlugSafe } from "@/lib/catalog-service";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

function toAbsoluteUrl(src: string): string {
  try {
    return new URL(src, SITE_CONFIG.url).toString();
  } catch {
    return `${SITE_CONFIG.url}${src.startsWith("/") ? src : `/${src}`}`;
  }
}

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const normalizedSlug = slug.trim();
  const product = await getProductBySlugSafe(normalizedSlug);
  if (!product) {
    return {
      title: "Slipper Not Found",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: `${product.name} (${product.productCode})`,
    description: product.description,
    alternates: {
      canonical: `/product/${product.slug}`,
    },
    openGraph: {
      type: "website",
      siteName: "SLIDESOL",
      title: `${product.name} — SLIDESOL`,
      description: product.description,
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
      images: [product.images.speaker],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — SLIDESOL`,
      description: product.description,
      images: [product.images.speaker],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const normalizedSlug = slug.trim();
  const [product, allProducts] = await Promise.all([
    getProductBySlugSafe(normalizedSlug),
    getAllProductsSafe(),
  ]);
  if (!product) notFound();

  const related = allProducts.products
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);

  const totalStock = product.variants.reduce(
    (sum, v) => sum + v.sizes.reduce((s, sz) => s + sz.stock, 0),
    0
  );

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.productCode,
    description: product.description,
    image: [
      toAbsoluteUrl(product.images.speaker),
      toAbsoluteUrl(product.images.side),
      toAbsoluteUrl(product.images.top),
    ],
    brand: { "@type": "Brand", name: "SLIDESOL" },
    offers: {
      "@type": "Offer",
      priceCurrency: "GHS",
      price: product.priceGHS,
      availability:
        totalStock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_CONFIG.url },
      {
        "@type": "ListItem",
        position: 2,
        name: "Collections",
        item: `${SITE_CONFIG.url}/collections/all`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: product.name,
        item: `${SITE_CONFIG.url}/product/${product.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <ProductDetailClient product={product} relatedProducts={related} />
    </>
  );
}
