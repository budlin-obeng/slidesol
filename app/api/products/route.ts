import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import { getSession, requireAdminSession } from "@/lib/auth";
import { maskProductStock, serializeProduct } from "@/lib/catalog-service";
import {
  ALLOWED_IMAGE_URL_ERROR,
  isAllowedProductImageUrl,
} from "@/lib/image-validation";
import { SITE_CONFIG } from "@/lib/site-config";

const VALID_STORE_IDS: string[] = SITE_CONFIG.stores.map((s) => s.id);

const MAX_AUTO_CODE_NUMBER = 999_999_999;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function strictNumber(schema: z.ZodNumber) {
  return z.preprocess((v) => {
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v.trim());
      return Number.isFinite(n) ? n : v;
    }
    return v;
  }, schema);
}

const imageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => isAllowedProductImageUrl(val, { allowEmpty: true }),
    ALLOWED_IMAGE_URL_ERROR
  );

const variantImagesSchema = z
  .object({
    speaker: imageUrlSchema.optional(),
    side: imageUrlSchema.optional(),
    top: imageUrlSchema.optional(),
    onFoot: imageUrlSchema.optional(),
  })
  .optional();

function cleanOptionalImages(images?: {
  speaker?: string;
  side?: string;
  top?: string;
  onFoot?: string;
}) {
  if (!images) return undefined;
  const cleaned: {
    speaker?: string;
    side?: string;
    top?: string;
    onFoot?: string;
  } = {};
  if (images.speaker && images.speaker.trim()) cleaned.speaker = images.speaker.trim();
  if (images.side && images.side.trim()) cleaned.side = images.side.trim();
  if (images.top && images.top.trim()) cleaned.top = images.top.trim();
  if (images.onFoot && images.onFoot.trim()) cleaned.onFoot = images.onFoot.trim();
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

const variantSchema = z.object({
  colorName: z.string().trim().min(1, "Color name is required.").max(60),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{3,8}$/, "Invalid color hex code."),
  sizes: z
    .array(
      z.object({
        size: z.string().trim().min(1).max(16),
        stock: strictNumber(z.number().int().min(0).max(10_000)),
      })
    )
    .min(1, "Each colorway must include at least one size.")
    .max(30)
    .refine(
      (sizes) => {
        const seen = new Set<string>();
        for (const entry of sizes) {
          const key = entry.size.trim().toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
        }
        return true;
      },
      "Duplicate size entries are not allowed within the same colorway."
    ),
  images: variantImagesSchema,
});

const createProductSchema = z.object({
  productCode: z
    .string()
    .trim()
    .max(32)
    .refine(
      (val) => val === "" || /^[A-Z0-9-]{2,32}$/i.test(val),
      "Product code must be 2-32 characters using letters, numbers, and hyphens only."
    )
    .optional(),
  name: z.string().trim().min(2).max(140),
  slug: z.string().trim().max(160).optional(),
  collectionName: z.string().trim().min(1).max(80).optional().default("Atelier Core"),
  category: z.enum(["Men", "Women", "Unisex"]).optional().default("Unisex"),
  style: z.string().trim().min(1).max(80).optional().default("Lifestyle Slipper"),
  priceGHS: strictNumber(z.number().min(1).max(100_000)),
  description: z.string().trim().min(2).max(2000),
  details: z.array(z.string().trim().max(300)).max(20).optional().default([]),
  images: z
    .object({
      speaker: imageUrlSchema.optional(),
      side: imageUrlSchema.optional(),
      top: imageUrlSchema.optional(),
      onFoot: imageUrlSchema.optional(),
    })
    .optional(),
  variants: z
    .array(variantSchema)
    .min(1, "At least one colorway is required.")
    .max(20)
    .refine(
      (variants) => {
        const seen = new Set<string>();
        for (const variant of variants) {
          const key = variant.colorName.trim().toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
        }
        return true;
      },
      "Duplicate colorway names are not allowed."
    ),
  availableStores: z
    .array(z.string().trim().min(1).max(60))
    .max(20)
    .refine(
      (ids) => ids.every((id) => VALID_STORE_IDS.includes(id)),
      "Invalid store selection."
    )
    .transform((ids) => Array.from(new Set(ids)))
    .optional()
    .default(() => [...VALID_STORE_IDS]),
  flags: z
    .object({
      isNewArrival: z.boolean().optional(),
      isBestSeller: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
    })
    .optional(),
});

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const q = (sp.get("q") || "").trim();
  const category = (sp.get("category") || "").trim().toLowerCase();
  const collection = (sp.get("collection") || "").trim();
  const style = (sp.get("style") || "").trim();
  const size = (sp.get("size") || "").trim();
  const color = (sp.get("color") || "").trim();

  const rawMinPrice = sp.get("minPrice");
  const rawMaxPrice = sp.get("maxPrice");
  const hasMinPrice = rawMinPrice !== null && rawMinPrice.trim() !== "";
  const hasMaxPrice = rawMaxPrice !== null && rawMaxPrice.trim() !== "";
  const parsedMinPrice = hasMinPrice ? Number(rawMinPrice) : NaN;
  const parsedMaxPrice = hasMaxPrice ? Number(rawMaxPrice) : NaN;
  const effectiveMinPrice =
    hasMinPrice && Number.isFinite(parsedMinPrice)
      ? Math.max(0, parsedMinPrice)
      : 0;

  const inStockOnly = sp.get("inStock") === "true";
  const featuredOnly = sp.get("featured") === "true";
  const newOnly = sp.get("newArrivals") === "true";
  const bestSellersOnly = sp.get("bestSellers") === "true";
  const sort = sp.get("sort") || "newest";

  const rawLimit = sp.get("limit");
  const hasLimit = rawLimit !== null && rawLimit.trim() !== "";
  const parsedLimit = hasLimit ? Number(rawLimit) : NaN;

  // If maxPrice <= 0 or limit <= 0 was explicitly supplied, return empty cleanly.
  if (
    (hasMaxPrice && Number.isFinite(parsedMaxPrice) && parsedMaxPrice <= 0) ||
    (hasLimit && Number.isFinite(parsedLimit) && parsedLimit <= 0)
  ) {
    return NextResponse.json({ products: [] });
  }

  const andConditions: Record<string, unknown>[] = [];

  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    andConditions.push({
      $or: [
        { name: regex },
        { productCode: regex },
        { collectionName: regex },
        { style: regex },
        { category: regex },
        { description: regex },
        { "variants.colorName": regex },
      ],
    });
  }

  if (category && category !== "all") {
    if (category === "women") {
      andConditions.push({ category: { $in: ["Women", "Unisex"] } });
    } else if (category === "men") {
      andConditions.push({ category: { $in: ["Men", "Unisex"] } });
    } else if (category === "unisex") {
      andConditions.push({ category: "Unisex" });
    } else {
      andConditions.push({
        category: new RegExp(`^${escapeRegex(category)}$`, "i"),
      });
    }
  }

  if (collection) {
    andConditions.push({
      collectionName: new RegExp(`^${escapeRegex(collection)}$`, "i"),
    });
  }

  if (style) {
    andConditions.push({
      style: new RegExp(`^${escapeRegex(style)}$`, "i"),
    });
  }

  const priceFilter: Record<string, number> = {};
  if (effectiveMinPrice > 0) {
    priceFilter.$gte = effectiveMinPrice;
  }
  if (hasMaxPrice && Number.isFinite(parsedMaxPrice)) {
    priceFilter.$lte = parsedMaxPrice;
  }
  if (Object.keys(priceFilter).length > 0) {
    andConditions.push({ priceGHS: priceFilter });
  }

  if (featuredOnly) {
    andConditions.push({ "flags.isFeatured": true });
  }
  if (newOnly) {
    andConditions.push({ "flags.isNewArrival": true });
  }
  if (bestSellersOnly) {
    andConditions.push({ "flags.isBestSeller": true });
  }

  if (color || size || inStockOnly) {
    const variantMatch: Record<string, unknown> = {};
    if (color) {
      variantMatch.colorName = new RegExp(`^${escapeRegex(color)}$`, "i");
    }
    if (size || inStockOnly) {
      const sizeMatch: Record<string, unknown> = {};
      if (size) {
        sizeMatch.size = new RegExp(`^${escapeRegex(size)}$`, "i");
      }
      if (inStockOnly) {
        sizeMatch.stock = { $gt: 0 };
      }
      variantMatch.sizes = { $elemMatch: sizeMatch };
    }
    andConditions.push({ variants: { $elemMatch: variantMatch } });
  }

  const mongoFilter =
    andConditions.length > 0 ? { $and: andConditions } : {};

  let mongoSort: Record<string, 1 | -1> = { createdAt: -1 };
  if (sort === "price_asc") {
    mongoSort = { priceGHS: 1, createdAt: -1 };
  } else if (sort === "price_desc") {
    mongoSort = { priceGHS: -1, createdAt: -1 };
  } else if (sort === "best_sellers") {
    mongoSort = { "flags.isBestSeller": -1, createdAt: -1 };
  } else if (sort === "featured") {
    mongoSort = { "flags.isFeatured": -1, createdAt: -1 };
  }

  try {
    await connectDB();

    const query = Product.find(mongoFilter).sort(mongoSort);
    if (hasLimit) {
      const safeLimit = Number.isFinite(parsedLimit)
        ? Math.min(100, Math.max(0, Math.floor(parsedLimit)))
        : 100;
      query.limit(safeLimit);
    }

    const [docs, session] = await Promise.all([
      query.lean(),
      getSession().catch(() => null),
    ]);

    const isAdmin = session?.role === "admin";
    const products = docs.map((doc) => {
      const serialized = serializeProduct(doc);
      return isAdmin ? serialized : maskProductStock(serialized);
    });

    return NextResponse.json({ products });
  } catch (err) {
    console.error("GET /api/products error:", err);
    return NextResponse.json(
      { error: "Catalog temporarily unavailable" },
      { status: 503 }
    );
  }
}

async function generateNextProductCode(offset = 0): Promise<string> {
  const existing = await Product.find({}, { productCode: 1 }).lean();
  let maxNumber = 0;
  for (const item of existing) {
    const match = /^SLD-(\d+)$/i.exec((item.productCode || "").trim());
    if (match && match[1].length <= 9) {
      const parsed = Number.parseInt(match[1], 10);
      if (
        Number.isSafeInteger(parsed) &&
        parsed <= MAX_AUTO_CODE_NUMBER &&
        parsed > maxNumber
      ) {
        maxNumber = parsed;
      }
    }
  }
  const nextNumber = maxNumber + 1 + offset;
  return `SLD-${String(nextNumber).padStart(3, "0")}`;
}

function getDuplicateConflictError(
  error: unknown
): { isDuplicate: boolean; field?: "productCode" | "slug"; message: string } {
  const mongoErr = error as {
    code?: number;
    keyPattern?: Record<string, unknown>;
    keyValue?: Record<string, unknown>;
  };
  if (mongoErr?.code !== 11000) {
    return { isDuplicate: false, message: "" };
  }
  if (mongoErr.keyPattern?.productCode || mongoErr.keyValue?.productCode) {
    return {
      isDuplicate: true,
      field: "productCode",
      message: "A product with this product code already exists.",
    };
  }
  if (mongoErr.keyPattern?.slug || mongoErr.keyValue?.slug) {
    return {
      isDuplicate: true,
      field: "slug",
      message: "A product with this slug already exists.",
    };
  }
  return {
    isDuplicate: true,
    message: "A product with this product code or slug already exists.",
  };
}

export async function POST(request: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return NextResponse.json(
        {
          error:
            firstIssue ||
            "Please provide valid product fields and stock quantities.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    await connectDB();

    const explicitCode =
      typeof data.productCode === "string" && data.productCode.trim().length > 0
        ? data.productCode.trim().toUpperCase()
        : null;
    const isAutoCode = !explicitCode;
    let resolvedProductCode = explicitCode || (await generateNextProductCode(0));

    const hasExplicitSlug =
      typeof data.slug === "string" && data.slug.trim().length > 0;

    if (hasExplicitSlug) {
      const normalizedExplicitSlug = data.slug!
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      if (normalizedExplicitSlug.length < 2) {
        return NextResponse.json(
          {
            error:
              "Slug must contain at least 2 lowercase letters, numbers, or hyphens.",
          },
          { status: 400 }
        );
      }
    }

    const rawBaseSlug = (hasExplicitSlug ? data.slug! : data.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const baseSlug =
      rawBaseSlug ||
      resolvedProductCode
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") ||
      "slipper";

    let slug = baseSlug;
    let slugTaken = await Product.exists({ slug });
    if (slugTaken) {
      if (hasExplicitSlug) {
        return NextResponse.json(
          { error: `A product with slug "${slug}" already exists.` },
          { status: 409 }
        );
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const suffix = crypto.randomBytes(2).toString("hex");
        const candidate = `${baseSlug}-${suffix}`;
        const exists = await Product.exists({ slug: candidate });
        if (!exists) {
          slug = candidate;
          slugTaken = null;
          break;
        }
      }
      if (slugTaken) {
        slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
      }
    }

    const cleanedVariants = data.variants.map((variant) => {
      const variantImages = cleanOptionalImages(variant.images);
      return {
        colorName: variant.colorName.trim(),
        colorHex: variant.colorHex.trim(),
        sizes: variant.sizes.map((s) => ({
          size: s.size.trim(),
          stock: Math.max(0, Math.floor(s.stock)),
        })),
        ...(variantImages ? { images: variantImages } : {}),
      };
    });

    const onFootImage = data.images?.onFoot?.trim() || "";

    let created = null;
    const maxAttempts = isAutoCode || !hasExplicitSlug ? 5 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        created = await Product.create({
          productCode: resolvedProductCode,
          name: data.name,
          slug,
          collectionName: data.collectionName,
          category: data.category,
          style: data.style,
          priceGHS: data.priceGHS,
          description: data.description,
          details: data.details.filter((d) => d.length > 0),
          images: {
            speaker:
              data.images?.speaker || "/images/products/sld-001-speaker.jpg",
            side: data.images?.side || "/images/products/sld-001-side.jpg",
            top: data.images?.top || "/images/products/sld-001-top.jpg",
            ...(onFootImage ? { onFoot: onFootImage } : {}),
          },
          variants: cleanedVariants,
          availableStores: data.availableStores,
          flags: {
            isNewArrival: Boolean(data.flags?.isNewArrival),
            isBestSeller: Boolean(data.flags?.isBestSeller),
            isFeatured: Boolean(data.flags?.isFeatured),
          },
        });
        break;
      } catch (createErr: unknown) {
        const conflict = getDuplicateConflictError(createErr);
        if (conflict.isDuplicate) {
          if (
            conflict.field === "productCode" &&
            isAutoCode &&
            attempt < maxAttempts - 1
          ) {
            resolvedProductCode = await generateNextProductCode(attempt + 1);
            continue;
          }
          if (
            conflict.field === "slug" &&
            !hasExplicitSlug &&
            attempt < maxAttempts - 1
          ) {
            slug = `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`;
            continue;
          }
          return NextResponse.json(
            { error: conflict.message },
            { status: 409 }
          );
        }
        throw createErr;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Unable to allocate a unique product code or slug. Please retry." },
        { status: 409 }
      );
    }

    revalidateTag("catalog");
    revalidateTag(`product:${created.slug}`);
    revalidatePath("/");
    revalidatePath("/collections/[slug]", "page");
    revalidatePath("/product/[slug]", "page");
    revalidatePath(`/product/${created.slug}`);
    revalidatePath("/sitemap.xml");

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (error) {
    const conflict = getDuplicateConflictError(error);
    if (conflict.isDuplicate) {
      return NextResponse.json({ error: conflict.message }, { status: 409 });
    }
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "Failed to create product. Please try again." },
      { status: 500 }
    );
  }
}
