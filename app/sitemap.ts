import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-config";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { COLLECTION_METADATA } from "@/lib/collections";
import { LEGAL_SLUGS } from "@/lib/legal-content";

export const revalidate = 300;

function toAbsoluteUrl(baseUrl: string, src?: string): string | null {
  if (!src || !src.trim()) return null;
  try {
    return new URL(src.trim(), baseUrl).toString();
  } catch {
    return `${baseUrl}${src.startsWith("/") ? src : `/${src}`}`;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_CONFIG.url;
  const now = new Date();
  const { products } = await getAllProductsSafe();

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/stores",
    "/fit-finder",
    "/ghana-delivery",
    "/faq",
    "/our-story",
    "/client-services",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "daily" : "weekly",
    priority: path === "" ? 1 : path === "/stores" ? 0.9 : 0.8,
  }));

  const collectionRoutes: MetadataRoute.Sitemap = Object.keys(
    COLLECTION_METADATA
  ).map((slug) => ({
    url: `${baseUrl}/collections/${slug}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.9,
  }));

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => {
    const productImages = [
      product.images.speaker,
      product.images.side,
      product.images.top,
      product.images.onFoot,
    ]
      .map((src) => toAbsoluteUrl(baseUrl, src))
      .filter((url): url is string => Boolean(url));

    return {
      url: `${baseUrl}/product/${product.slug}`,
      lastModified: product.createdAt ? new Date(product.createdAt) : now,
      changeFrequency: "daily",
      priority: 0.9,
      ...(productImages.length > 0 ? { images: productImages } : {}),
    };
  });

  const legalRoutes: MetadataRoute.Sitemap = LEGAL_SLUGS.map((slug) => ({
    url: `${baseUrl}/legal/${slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.4,
  }));

  return [...staticRoutes, ...collectionRoutes, ...productRoutes, ...legalRoutes];
}
