import { cache } from "react";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { SITE_CONFIG } from "@/lib/site-config";
import Product, { IProduct } from "@/models/Product";

export interface SerializedVariantImages {
  speaker?: string;
  side?: string;
  top?: string;
  onFoot?: string;
}

export interface SerializedProduct {
  _id: string;
  productCode: string;
  name: string;
  slug: string;
  collectionName: string;
  category: "Men" | "Women" | "Unisex";
  style: string;
  priceGHS: number;
  description: string;
  details: string[];
  images: {
    speaker: string;
    side: string;
    top: string;
    onFoot?: string;
  };
  variants: {
    colorName: string;
    colorHex: string;
    sizes: { size: string; stock: number }[];
    images?: SerializedVariantImages;
  }[];
  availableStores: string[];
  flags: {
    isNewArrival: boolean;
    isBestSeller: boolean;
    isFeatured: boolean;
  };
  createdAt?: string;
}

export interface CatalogResult {
  products: SerializedProduct[];
  source: "mongodb";
  error?: boolean;
}

type LeanProductDoc = Pick<
  IProduct,
  | "productCode"
  | "name"
  | "slug"
  | "collectionName"
  | "category"
  | "style"
  | "priceGHS"
  | "description"
  | "details"
  | "images"
  | "variants"
  | "flags"
> & {
  _id: unknown;
  availableStores?: string[];
  createdAt?: Date | string;
};

function serializeVariantImages(
  images?: SerializedVariantImages
): SerializedVariantImages | undefined {
  if (!images) return undefined;
  const cleaned: SerializedVariantImages = {};
  if (typeof images.speaker === "string" && images.speaker.trim()) {
    cleaned.speaker = images.speaker.trim();
  }
  if (typeof images.side === "string" && images.side.trim()) {
    cleaned.side = images.side.trim();
  }
  if (typeof images.top === "string" && images.top.trim()) {
    cleaned.top = images.top.trim();
  }
  if (typeof images.onFoot === "string" && images.onFoot.trim()) {
    cleaned.onFoot = images.onFoot.trim();
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function serializeProduct(d: LeanProductDoc): SerializedProduct {
  const onFoot =
    typeof d.images?.onFoot === "string" && d.images.onFoot.trim()
      ? d.images.onFoot.trim()
      : undefined;

  const validStoreIds = new Set<string>(SITE_CONFIG.stores.map((s) => s.id));
  const availableStores = Array.isArray(d.availableStores)
    ? Array.from(
        new Set(
          d.availableStores.filter(
            (id): id is string => typeof id === "string" && validStoreIds.has(id)
          )
        )
      )
    : SITE_CONFIG.stores.map((s) => s.id);

  return {
    _id: String(d._id),
    productCode: d.productCode,
    name: d.name,
    slug: d.slug,
    collectionName: d.collectionName,
    category: d.category,
    style: d.style,
    priceGHS: d.priceGHS,
    description: d.description,
    details: d.details || [],
    images: {
      speaker: d.images.speaker,
      side: d.images.side,
      top: d.images.top,
      ...(onFoot ? { onFoot } : {}),
    },
    variants: (d.variants || []).map((variant) => {
      const variantImages = serializeVariantImages(variant.images);
      return {
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        sizes: variant.sizes,
        ...(variantImages ? { images: variantImages } : {}),
      };
    }),
    availableStores,
    flags: d.flags,
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : undefined,
  };
}

/**
 * Clamps stock integers for public API responses so exact warehouse counts
 * are never exposed while preserving out-of-stock (0), low-stock (<= 3 -> 2),
 * and in-stock (> 3 -> 10) storefront UI cues.
 */
export function maskStockCount(stock: number): number {
  if (stock <= 0) return 0;
  if (stock <= 3) return 2;
  return 10;
}

export function maskProductStock(
  product: SerializedProduct
): SerializedProduct {
  return {
    ...product,
    variants: product.variants.map((variant) => ({
      ...variant,
      sizes: variant.sizes.map((entry) => ({
        ...entry,
        stock: maskStockCount(entry.stock),
      })),
    })),
  };
}

const fetchAllProductsCached = unstable_cache(
  async (): Promise<SerializedProduct[]> => {
    await connectDB();
    const docs = await Product.find().sort({ createdAt: -1 }).lean();
    return docs.map((d) => serializeProduct(d as unknown as LeanProductDoc));
  },
  ["catalog:all-products"],
  { tags: ["catalog"], revalidate: 300 }
);

export const getAllProductsSafe = cache(async (): Promise<CatalogResult> => {
  try {
    const products = await fetchAllProductsCached();
    return { products, source: "mongodb" };
  } catch (err) {
    console.error("Catalog getAllProductsSafe error:", err);
    return { products: [], source: "mongodb", error: true };
  }
});

export const getProductBySlugSafe = cache(
  async (slug: string): Promise<SerializedProduct | null> => {
    const normalized = slug.trim().toLowerCase();
    const upperCode = slug.trim().toUpperCase();

    const fetchBySlugCached = unstable_cache(
      async (): Promise<SerializedProduct | null> => {
        await connectDB();
        const doc = await Product.findOne({
          $or: [{ slug: normalized }, { productCode: upperCode }],
        }).lean();
        if (!doc) {
          return null;
        }
        return serializeProduct(doc as unknown as LeanProductDoc);
      },
      ["catalog:product", normalized],
      { tags: ["catalog", `product:${normalized}`], revalidate: 300 }
    );

    return fetchBySlugCached();
  }
);

export const getRelatedProductsSafe = cache(
  async (
    excludeSlug: string,
    category: string,
    limit = 4
  ): Promise<SerializedProduct[]> => {
    const normalizedExclude = excludeSlug.trim().toLowerCase();
    const normalizedCategory = category.trim();
    const safeLimit = Math.max(1, Math.min(12, Math.floor(limit)));

    const fetchRelatedCached = unstable_cache(
      async (): Promise<SerializedProduct[]> => {
        await connectDB();

        const categoryFilter =
          normalizedCategory === "Men" || normalizedCategory === "Women"
            ? { $in: [normalizedCategory, "Unisex"] }
            : normalizedCategory;

        let docs = await Product.find({
          slug: { $ne: normalizedExclude },
          ...(normalizedCategory ? { category: categoryFilter } : {}),
        })
          .sort({ "flags.isBestSeller": -1, createdAt: -1 })
          .limit(safeLimit)
          .lean();

        if (docs.length < safeLimit) {
          const existingIds = docs.map((d) => d._id);
          const fallbackDocs = await Product.find({
            slug: { $ne: normalizedExclude },
            _id: { $nin: existingIds },
          })
            .sort({ "flags.isBestSeller": -1, createdAt: -1 })
            .limit(safeLimit - docs.length)
            .lean();
          docs = [...docs, ...fallbackDocs];
        }

        return docs.map((d) => serializeProduct(d as unknown as LeanProductDoc));
      },
      [
        "catalog:related",
        normalizedExclude,
        normalizedCategory.toLowerCase(),
        String(safeLimit),
      ],
      { tags: ["catalog"], revalidate: 300 }
    );

    try {
      return await fetchRelatedCached();
    } catch (err) {
      console.error("Catalog getRelatedProductsSafe error:", err);
      return [];
    }
  }
);
