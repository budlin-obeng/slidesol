import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import { requireAdminSession } from "@/lib/auth";
import { getAllProductsSafe } from "@/lib/catalog-service";
import {
  ALLOWED_IMAGE_URL_ERROR,
  isAllowedProductImageUrl,
} from "@/lib/image-validation";

const MAX_AUTO_CODE_NUMBER = 999_999_999;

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
  const q = (sp.get("q") || "").trim().toLowerCase();
  const category = (sp.get("category") || "").trim().toLowerCase();
  const collection = (sp.get("collection") || "").trim().toLowerCase();
  const style = (sp.get("style") || "").trim().toLowerCase();
  const size = (sp.get("size") || "").trim().toLowerCase();
  const color = (sp.get("color") || "").trim().toLowerCase();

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
  const newOnly = sp.get("newArrivals") === "true";
  const bestSellersOnly = sp.get("bestSellers") === "true";
  const sort = sp.get("sort") || "newest";

  const rawLimit = sp.get("limit");
  const hasLimit = rawLimit !== null && rawLimit.trim() !== "";
  const parsedLimit = hasLimit ? Number(rawLimit) : NaN;

  const { products, source } = await getAllProductsSafe();

  // If maxPrice <= 0 or limit <= 0 was explicitly supplied, return empty cleanly.
  if (
    (hasMaxPrice && Number.isFinite(parsedMaxPrice) && parsedMaxPrice <= 0) ||
    (hasLimit && Number.isFinite(parsedLimit) && parsedLimit <= 0)
  ) {
    return NextResponse.json({ products: [], source });
  }

  let filtered = products.filter((p) => {
    if (q) {
      const colorNames = p.variants.map((v) => v.colorName).join(" ");
      const hay =
        `${p.name} ${p.productCode} ${p.collectionName} ${p.style} ${p.category} ${p.description} ${colorNames}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (category && category !== "all") {
      const productCategory = p.category.toLowerCase();
      if (category === "women" || category === "men") {
        if (productCategory !== category && productCategory !== "unisex") {
          return false;
        }
      } else if (productCategory !== category) {
        return false;
      }
    }
    if (collection && p.collectionName.toLowerCase() !== collection) {
      return false;
    }
    if (style && p.style.toLowerCase() !== style) {
      return false;
    }
    if (effectiveMinPrice > 0 && p.priceGHS < effectiveMinPrice) return false;
    if (
      hasMaxPrice &&
      Number.isFinite(parsedMaxPrice) &&
      p.priceGHS > parsedMaxPrice
    ) {
      return false;
    }
    if (newOnly && !p.flags.isNewArrival) return false;
    if (bestSellersOnly && !p.flags.isBestSeller) return false;

    if (color || size || inStockOnly) {
      const hasMatchingVariant = p.variants.some((v) => {
        if (color && v.colorName.trim().toLowerCase() !== color) {
          return false;
        }
        if (size) {
          return v.sizes.some(
            (s) =>
              s.size.trim().toLowerCase() === size &&
              (!inStockOnly || s.stock > 0)
          );
        }
        if (inStockOnly) {
          return v.sizes.some((s) => s.stock > 0);
        }
        return true;
      });
      if (!hasMatchingVariant) return false;
    }

    return true;
  });

  if (sort === "price_asc") {
    filtered = [...filtered].sort((a, b) => a.priceGHS - b.priceGHS);
  } else if (sort === "price_desc") {
    filtered = [...filtered].sort((a, b) => b.priceGHS - a.priceGHS);
  } else if (sort === "best_sellers") {
    filtered = [...filtered].sort(
      (a, b) => Number(b.flags.isBestSeller) - Number(a.flags.isBestSeller)
    );
  } else if (sort === "featured") {
    filtered = [...filtered].sort(
      (a, b) => Number(b.flags.isFeatured) - Number(a.flags.isFeatured)
    );
  }

  if (hasLimit) {
    const safeLimit = Number.isFinite(parsedLimit)
      ? Math.min(100, Math.max(0, Math.floor(parsedLimit)))
      : 100;
    filtered = filtered.slice(0, safeLimit);
  }

  return NextResponse.json({ products: filtered, source });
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

    const cleanedVariants = data.variants.map((variant) => ({
      colorName: variant.colorName.trim(),
      colorHex: variant.colorHex.trim(),
      sizes: variant.sizes.map((s) => ({
        size: s.size.trim(),
        stock: Math.max(0, Math.floor(s.stock)),
      })),
    }));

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
          },
          variants: cleanedVariants,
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
