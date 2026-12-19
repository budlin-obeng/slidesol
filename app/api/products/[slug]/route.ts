import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import Review from "@/models/Review";
import BackInStockAlert from "@/models/BackInStockAlert";
import { getSession, requireAdminSession } from "@/lib/auth";
import { getProductBySlugSafe, maskProductStock } from "@/lib/catalog-service";
import {
  ALLOWED_IMAGE_URL_ERROR,
  isAllowedProductImageUrl,
} from "@/lib/image-validation";
import {
  detectRestockedVariants,
  dispatchRestockAlerts,
} from "@/lib/services/restock-alerts";
import { SITE_CONFIG } from "@/lib/site-config";

const VALID_STORE_IDS: string[] = SITE_CONFIG.stores.map((s) => s.id);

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

function revalidateProductPaths(slugs: Array<string | undefined>) {
  revalidateTag("catalog");
  revalidatePath("/");
  revalidatePath("/collections/[slug]", "page");
  revalidatePath("/product/[slug]", "page");
  revalidatePath("/sitemap.xml");
  const uniqueSlugs = new Set(
    slugs
      .filter((s): s is string => Boolean(s && s.trim()))
      .map((s) => s.trim().toLowerCase())
  );
  for (const s of uniqueSlugs) {
    revalidateTag(`product:${s}`);
    revalidatePath(`/product/${s}`);
  }
}

const imageUrlSchema = z
  .string()
  .trim()
  .min(1, ALLOWED_IMAGE_URL_ERROR)
  .max(500)
  .refine(
    (val) => isAllowedProductImageUrl(val, { allowEmpty: false }),
    ALLOWED_IMAGE_URL_ERROR
  );

const optionalImageUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => isAllowedProductImageUrl(val, { allowEmpty: true }),
    ALLOWED_IMAGE_URL_ERROR
  );

const variantImagesSchema = z
  .object({
    speaker: optionalImageUrlSchema.optional(),
    side: optionalImageUrlSchema.optional(),
    top: optionalImageUrlSchema.optional(),
    onFoot: optionalImageUrlSchema.optional(),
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

const stockUpdateSchema = z
  .object({
    colorName: z.string().trim().min(1).max(60),
    size: z.string().trim().min(1).max(16),
    stock: strictNumber(z.number().int().min(0).max(10_000)).optional(),
    delta: strictNumber(z.number().int().min(-1000).max(1000)).optional(),
  })
  .strict()
  .refine(
    (val) =>
      (val.stock !== undefined && val.delta === undefined) ||
      (val.stock === undefined && val.delta !== undefined),
    "Provide either stock or delta (not both) in stockUpdate."
  );

const patchProductSchema = z
  .object({
    productCode: z
      .string()
      .trim()
      .regex(
        /^[A-Z0-9-]{2,32}$/i,
        "Product code must be 2-32 characters using letters, numbers, and hyphens only."
      )
      .optional(),
    name: z.string().trim().min(2).max(140).optional(),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .regex(
        /^[a-z0-9-]+$/,
        "Slug must contain lowercase letters, numbers, and hyphens only."
      )
      .optional(),
    collectionName: z.string().trim().min(1).max(80).optional(),
    category: z.enum(["Men", "Women", "Unisex"]).optional(),
    style: z.string().trim().min(1).max(80).optional(),
    priceGHS: strictNumber(z.number().min(1).max(100_000)).optional(),
    description: z.string().trim().min(2).max(2000).optional(),
    details: z.array(z.string().trim().max(300)).max(20).optional(),
    images: z
      .object({
        speaker: imageUrlSchema,
        side: imageUrlSchema,
        top: imageUrlSchema,
        onFoot: optionalImageUrlSchema.optional(),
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
      )
      .optional(),
    stockUpdate: stockUpdateSchema.optional(),
    availableStores: z
      .array(z.string().trim().min(1).max(60))
      .max(20)
      .refine(
        (ids) => ids.every((id) => VALID_STORE_IDS.includes(id)),
        "Invalid store selection."
      )
      .transform((ids) => Array.from(new Set(ids)))
      .optional(),
    flags: z
      .object({
        isNewArrival: z.boolean(),
        isBestSeller: z.boolean(),
        isFeatured: z.boolean(),
      })
      .optional(),
  })
  .strict();

function getDuplicateConflictMessage(error: unknown): string | null {
  const mongoErr = error as {
    code?: number;
    keyPattern?: Record<string, unknown>;
    keyValue?: Record<string, unknown>;
  };
  if (mongoErr?.code !== 11000) return null;
  if (mongoErr.keyPattern?.productCode || mongoErr.keyValue?.productCode) {
    return "A product with this product code already exists.";
  }
  if (mongoErr.keyPattern?.slug || mongoErr.keyValue?.slug) {
    return "A product with this slug already exists.";
  }
  return "A product with this product code or slug already exists.";
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const [product, session] = await Promise.all([
      getProductBySlugSafe(slug),
      getSession().catch(() => null),
    ]);
    if (!product) {
      return NextResponse.json({ error: "Slipper not found." }, { status: 404 });
    }
    const isAdmin = session?.role === "admin";
    return NextResponse.json({
      product: isAdmin ? product : maskProductStock(product),
    });
  } catch (error) {
    console.error("Load product error:", error);
    return NextResponse.json(
      { error: "Catalog temporarily unavailable." },
      { status: 503 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  try {
    const { slug } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = patchProductSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message;
      return NextResponse.json(
        { error: firstIssue || "Invalid product update fields." },
        { status: 400 }
      );
    }

    const { stockUpdate, ...rest } = parsed.data;

    if (stockUpdate && rest.variants) {
      return NextResponse.json(
        { error: "Cannot combine stockUpdate with full variants replacement." },
        { status: 400 }
      );
    }

    const updateSet: Record<string, unknown> = { ...rest };
    if (typeof rest.productCode === "string") {
      updateSet.productCode = rest.productCode.toUpperCase();
    }
    if (typeof rest.slug === "string") {
      updateSet.slug = rest.slug.toLowerCase();
    }
    if (rest.images) {
      const cleanedOnFoot = rest.images.onFoot?.trim() || "";
      updateSet.images = {
        speaker: rest.images.speaker,
        side: rest.images.side,
        top: rest.images.top,
        ...(cleanedOnFoot ? { onFoot: cleanedOnFoot } : {}),
      };
    }
    if (rest.variants) {
      updateSet.variants = rest.variants.map((variant) => {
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
    }

    if (!stockUpdate && Object.keys(updateSet).length === 0) {
      return NextResponse.json(
        { error: "No valid fields provided for update." },
        { status: 400 }
      );
    }

    await connectDB();

    const lookupFilter = {
      $or: [
        { slug: slug.toLowerCase() },
        { productCode: slug.toUpperCase() },
        ...(mongoose.Types.ObjectId.isValid(slug) ? [{ _id: slug }] : []),
      ],
    };

    const existing = await Product.findOne(lookupFilter).lean();
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    let updated = null;

    if (stockUpdate) {
      const targetColor = stockUpdate.colorName.trim().toLowerCase();
      const targetSize = stockUpdate.size.trim().toLowerCase();
      const matchedVariant = existing.variants.find(
        (v) => v.colorName.trim().toLowerCase() === targetColor
      );
      const matchedSize = matchedVariant?.sizes.find(
        (s) => s.size.trim().toLowerCase() === targetSize
      );

      if (!matchedVariant || !matchedSize) {
        return NextResponse.json(
          { error: "Colorway or size not found on this product." },
          { status: 404 }
        );
      }

      const stockFilter = {
        _id: existing._id,
        variants: {
          $elemMatch: {
            colorName: matchedVariant.colorName,
            sizes: {
              $elemMatch: {
                size: matchedSize.size,
              },
            },
          },
        },
      };

      if (stockUpdate.stock !== undefined) {
        updated = await Product.findOneAndUpdate(
          stockFilter,
          {
            $set: {
              ...updateSet,
              "variants.$[v].sizes.$[s].stock": stockUpdate.stock,
            },
          },
          {
            new: true,
            runValidators: true,
            arrayFilters: [
              { "v.colorName": matchedVariant.colorName },
              { "s.size": matchedSize.size },
            ],
          }
        );
      } else {
        const delta = stockUpdate.delta ?? 0;
        const literalUpdateSet: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(updateSet)) {
          literalUpdateSet[key] = { $literal: val };
        }

        updated = await Product.findOneAndUpdate(
          stockFilter,
          [
            {
              $set: {
                ...literalUpdateSet,
                variants: {
                  $map: {
                    input: "$variants",
                    as: "v",
                    in: {
                      $cond: [
                        {
                          $eq: [
                            "$$v.colorName",
                            { $literal: matchedVariant.colorName },
                          ],
                        },
                        {
                          $mergeObjects: [
                            "$$v",
                            {
                              sizes: {
                                $map: {
                                  input: "$$v.sizes",
                                  as: "s",
                                  in: {
                                    $cond: [
                                      {
                                        $eq: [
                                          "$$s.size",
                                          { $literal: matchedSize.size },
                                        ],
                                      },
                                      {
                                        $mergeObjects: [
                                          "$$s",
                                          {
                                            stock: {
                                              $min: [
                                                10_000,
                                                {
                                                  $max: [
                                                    0,
                                                    {
                                                      $add: [
                                                        "$$s.stock",
                                                        delta,
                                                      ],
                                                    },
                                                  ],
                                                },
                                              ],
                                            },
                                          },
                                        ],
                                      },
                                      "$$s",
                                    ],
                                  },
                                },
                              },
                            },
                          ],
                        },
                        "$$v",
                      ],
                    },
                  },
                },
              },
            },
          ],
          { new: true, updatePipeline: true }
        );
      }
    } else {
      updated = await Product.findOneAndUpdate(
        { _id: existing._id },
        { $set: updateSet },
        { new: true, runValidators: true }
      );
    }

    if (!updated) {
      return NextResponse.json(
        {
          error: stockUpdate
            ? "Colorway or size not found on this product."
            : "Product not found.",
        },
        { status: 404 }
      );
    }

    if (existing.productCode !== updated.productCode) {
      await Promise.all([
        Review.updateMany(
          { productCode: existing.productCode },
          { $set: { productCode: updated.productCode } }
        ),
        BackInStockAlert.updateMany(
          { productCode: existing.productCode },
          { $set: { productCode: updated.productCode } }
        ),
      ]);
    }

    const restockedVariants = detectRestockedVariants(
      existing.variants || [],
      updated.variants || []
    );
    if (restockedVariants.length > 0) {
      try {
        await dispatchRestockAlerts({
          productCode: updated.productCode,
          productName: updated.name,
          productSlug: updated.slug,
          restocked: restockedVariants,
        });
      } catch (restockErr) {
        console.warn("Restock alert dispatch warning:", restockErr);
      }
    }

    revalidateProductPaths([slug.toLowerCase(), existing.slug, updated.slug]);

    return NextResponse.json({ product: updated });
  } catch (error) {
    const conflictMsg = getDuplicateConflictMessage(error);
    if (conflictMsg) {
      return NextResponse.json({ error: conflictMsg }, { status: 409 });
    }
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "Failed to update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  try {
    const { slug } = await context.params;
    await connectDB();

    const deleted = await Product.findOneAndDelete({
      $or: [
        { slug: slug.toLowerCase() },
        { productCode: slug.toUpperCase() },
        ...(mongoose.Types.ObjectId.isValid(slug) ? [{ _id: slug }] : []),
      ],
    });

    if (!deleted) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }

    await Promise.all([
      Review.deleteMany({ productCode: deleted.productCode }),
      BackInStockAlert.deleteMany({ productCode: deleted.productCode }),
    ]);

    revalidateProductPaths([slug.toLowerCase(), deleted.slug]);

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: "Failed to delete product." },
      { status: 500 }
    );
  }
}
