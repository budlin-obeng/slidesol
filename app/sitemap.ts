import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-config";
import { getAllProductsSafe } from "@/lib/catalog-service";
import { COLLECTION_METADATA } from "@/lib/seed-data";
import { LEGAL_SLUGS } from "@/lib/legal-content";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_CONFIG.url;
  const now = new Date();
  const { products } = await getAllProductsSafe();

  const staticRoutes = [
    "",
    "/fit-finder",
    "/ghana-delivery",
    "/faq",
    "/our-story",
    "/stores",
    "/client-services",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: now,
    changeFrequency: "weekly" as const,
    priority: path === "" ? 1 : 0.8,
  }));

  const collectionRoutes = Object.keys(COLLECTION_METADATA).map((slug) => ({
    url: `${baseUrl}/collections/${slug}`,
    lastModified: now,
    changeFrequency: "daily" as const,
    priority: 0.9,
  }));

  const productRoutes = products.map((product) => ({
    url: `${baseUrl}/product/${product.slug}`,
    lastModified: product.createdAt ? new Date(product.createdAt) : now,
    changeFrequency: "daily" as const,
    priority: 0.9,
  }));

  const legalRoutes = LEGAL_SLUGS.map((slug) => ({
    url: `${baseUrl}/legal/${slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: 0.4,
  }));

  return [...staticRoutes, ...collectionRoutes, ...productRoutes, ...legalRoutes];
}
