import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";
import {
  getProductBySlugSafe,
  getRelatedProductsSafe,
} from "@/lib/catalog-service";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";
import { connectDB } from "@/lib/db";
import Review from "@/models/Review";

function toAbsoluteUrl(src: string): string {
  try {
    return new URL(src, SITE_CONFIG.url).toString();
  } catch {
    return `${SITE_CONFIG.url}${src.startsWith("/") ? src : `/${src}`}`;
  }
}

export const revalidate = 300;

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
    description: `${product.description} Shop ${product.name} in Accra & Kumasi, Ghana with Speedaf nationwide delivery and DHL worldwide shipping.`,
    keywords: [
      product.name,
      product.productCode,
      `${product.category} slippers Ghana`,
      `${product.style} Accra`,
      "SLIDESOL",
      "luxury slippers Ghana",
    ],
    alternates: {
      canonical: `/product/${product.slug}`,
    },
    openGraph: {
      type: "website",
      locale: "en_GH",
      siteName: "SLIDESOL",
      title: `${product.name} — SLIDESOL`,
      description: product.description,
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
      images: [
        {
          url: product.images.speaker,
          alt: `${product.name} — SLIDESOL ${product.category} luxury slippers`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} — SLIDESOL`,
      description: product.description,
      images: [product.images.speaker],
    },
    other: {
      "product:price:amount": String(product.priceGHS),
      "product:price:currency": "GHS",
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
  const product = await getProductBySlugSafe(normalizedSlug);
  if (!product) notFound();

  const [related, reviews] = await Promise.all([
    getRelatedProductsSafe(product.slug, product.category, 4),
    (async () => {
      try {
        await connectDB();
        return await Review.find({ productCode: product.productCode })
          .sort({ createdAt: -1 })
          .limit(10)
          .lean();
      } catch {
        return [];
      }
    })(),
  ]);

  const totalStock = product.variants.reduce(
    (sum, v) => sum + v.sizes.reduce((s, sz) => s + sz.stock, 0),
    0
  );

  const stockedStores = SITE_CONFIG.stores.filter((store) =>
    (product.availableStores ?? SITE_CONFIG.stores.map((s) => s.id)).includes(
      store.id
    )
  );

  const avgRating =
    reviews.length > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) /
            reviews.length
          ).toFixed(1)
        )
      : null;

  const productImages = [
    toAbsoluteUrl(product.images.speaker),
    toAbsoluteUrl(product.images.side),
    toAbsoluteUrl(product.images.top),
    ...(product.images.onFoot ? [toAbsoluteUrl(product.images.onFoot)] : []),
  ];

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.productCode,
    mpn: product.productCode,
    category: `${product.category} > ${product.style}`,
    color: product.variants.map((v) => v.colorName).join(", "),
    description: product.description,
    image: productImages,
    brand: { "@type": "Brand", name: "SLIDESOL" },
    offers: {
      "@type": "Offer",
      priceCurrency: "GHS",
      price: product.priceGHS,
      itemCondition: "https://schema.org/NewCondition",
      availability:
        totalStock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: `${SITE_CONFIG.url}/product/${product.slug}`,
      seller: {
        "@type": "Organization",
        name: SITE_CONFIG.name,
        url: SITE_CONFIG.url,
      },
      ...(stockedStores.length > 0
        ? {
            availableAtOrFrom: stockedStores.map((store) => ({
              "@type": "ShoeStore",
              "@id": `${SITE_CONFIG.url}/stores#${store.id}`,
              name: store.name,
              address: {
                "@type": "PostalAddress",
                streetAddress: store.address,
                addressLocality: store.city,
                addressRegion: store.region,
                postalCode: store.ghanaPostGps,
                addressCountry: "GH",
              },
            })),
          }
        : {}),
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: 40,
          currency: "GHS",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "GH",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 1,
            maxValue: 3,
            unitCode: "DAY",
          },
        },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "GH",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/FreeReturn",
      },
    },
    ...(avgRating && reviews.length > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: avgRating,
            reviewCount: reviews.length,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.authorName },
            datePublished: r.createdAt
              ? new Date(r.createdAt).toISOString().split("T")[0]
              : undefined,
            name: r.title || undefined,
            reviewBody: r.comment,
            reviewRating: {
              "@type": "Rating",
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_CONFIG.url },
      {
        "@type": "ListItem",
        position: 2,
        name: "Shop",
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
