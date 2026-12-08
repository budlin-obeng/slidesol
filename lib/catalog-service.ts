import { cache } from "react";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import { SEED_PRODUCTS } from "@/lib/seed-data";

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
  };
  variants: {
    colorName: string;
    colorHex: string;
    sizes: { size: string; stock: number }[];
  }[];
  flags: {
    isNewArrival: boolean;
    isBestSeller: boolean;
    isFeatured: boolean;
  };
  createdAt?: string;
}

function serializeSeedFallback(): SerializedProduct[] {
  return SEED_PRODUCTS.map((p, idx) => ({
    ...p,
    _id: `seed-${idx + 1}`,
    createdAt: new Date(Date.now() - idx * 86400000).toISOString(),
  }));
}

export const getAllProductsSafe = cache(async (): Promise<{
  products: SerializedProduct[];
  source: "mongodb" | "fallback";
}> => {
  try {
    await connectDB();
    const docs = await Product.find().sort({ createdAt: -1 }).lean();
    if (docs.length === 0) {
      return { products: serializeSeedFallback(), source: "fallback" };
    }
    return {
      products: docs.map((d) => ({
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
        images: d.images,
        variants: d.variants,
        flags: d.flags,
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : undefined,
      })),
      source: "mongodb",
    };
  } catch {
    return { products: serializeSeedFallback(), source: "fallback" };
  }
});

export const getProductBySlugSafe = cache(
  async (slug: string): Promise<SerializedProduct | null> => {
    const normalized = slug.trim().toLowerCase();
    const upperCode = slug.trim().toUpperCase();

    try {
      await connectDB();
      const doc = await Product.findOne({
        $or: [{ slug: normalized }, { productCode: upperCode }],
      }).lean();
      if (doc) {
        return {
          _id: String(doc._id),
          productCode: doc.productCode,
          name: doc.name,
          slug: doc.slug,
          collectionName: doc.collectionName,
          category: doc.category,
          style: doc.style,
          priceGHS: doc.priceGHS,
          description: doc.description,
          details: doc.details || [],
          images: doc.images,
          variants: doc.variants,
          flags: doc.flags,
          createdAt: doc.createdAt
            ? new Date(doc.createdAt).toISOString()
            : undefined,
        };
      }

      // Only fall back to seed data when the database has zero live products.
      const liveCount = await Product.countDocuments();
      if (liveCount > 0) {
        return null;
      }
    } catch {
      // MongoDB unavailable — fall back to seed preview data below.
    }

    const fallback = serializeSeedFallback().find(
      (p) => p.slug === normalized || p.productCode === upperCode
    );
    return fallback || null;
  }
);
