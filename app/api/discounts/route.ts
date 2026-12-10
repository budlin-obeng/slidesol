import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import DiscountCode from "@/models/DiscountCode";
import { requireAdminSession } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/audit";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

function strictNumericInput(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return Number.NaN;
}

function parseExpiryDate(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999));
    if (
      Number.isNaN(date.getTime()) ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const isoPrefix = /^(\d{4})-(\d{2})-(\d{2})[T\s]/.exec(trimmed);
  if (isoPrefix) {
    const year = Number(isoPrefix[1]);
    const month = Number(isoPrefix[2]);
    const day = Number(isoPrefix[3]);
    const checkUtc = new Date(Date.UTC(year, month - 1, day));
    if (
      checkUtc.getUTCFullYear() !== year ||
      checkUtc.getUTCMonth() !== month - 1 ||
      checkUtc.getUTCDate() !== day
    ) {
      return null;
    }
  }

  return parsed;
}

const createDiscountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, hyphens, and underscores."),
  discountPercent: z.preprocess(
    strictNumericInput,
    z.number().finite().min(1).max(90)
  ),
  isBirthdayCode: z.boolean().optional().default(false),
  expiresAt: z
    .string()
    .optional()
    .refine(
      (val) =>
        val === undefined ||
        val.trim() === "" ||
        parseExpiryDate(val) !== null,
      "Invalid expiration date."
    ),
  usageLimit: z
    .preprocess(
      strictNumericInput,
      z.number().int().min(1).max(100_000).optional()
    )
    .default(100),
  isActive: z.boolean().optional().default(true),
});

const patchDiscountSchema = z.object({
  id: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), {
    message: "Invalid discount ID.",
  }),
  isActive: z.boolean().optional(),
  discountPercent: z
    .preprocess(strictNumericInput, z.number().finite().min(1).max(90).optional())
    .optional(),
  usageLimit: z
    .preprocess(
      strictNumericInput,
      z.number().int().min(1).max(100_000).optional()
    )
    .optional(),
  expiresAt: z
    .string()
    .refine((val) => parseExpiryDate(val) !== null, "Invalid date.")
    .optional(),
});

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  try {
    await connectDB();
    const discounts = await DiscountCode.find()
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return NextResponse.json({ discounts });
  } catch (error) {
    console.error("Load discounts error:", error);
    return NextResponse.json(
      { error: "Failed to load discount codes." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const postLimit = await checkRateLimitAsync(`admin:discounts:${admin.userId}`, {
    limit: 30,
    windowMs: 15 * 60_000,
  });
  if (!postLimit.allowed) {
    return rateLimitResponse(postLimit.retryAfterSeconds, "Too many discount changes. Please wait.");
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

    const parsed = createDiscountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide valid discount code details." },
        { status: 400 }
      );
    }

    const parsedExpiry = parsed.data.expiresAt?.trim()
      ? parseExpiryDate(parsed.data.expiresAt)
      : null;

    await connectDB();
    const created = await DiscountCode.create({
      code: parsed.data.code.toUpperCase(),
      discountPercent: parsed.data.discountPercent,
      isBirthdayCode: parsed.data.isBirthdayCode,
      expiresAt: parsedExpiry ?? new Date(Date.now() + 90 * 86_400_000),
      usageLimit: parsed.data.usageLimit,
      isActive: parsed.data.isActive,
    });
    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "discount.create",
      resourceType: "DiscountCode",
      resourceId: created.code,
      summary: `${created.discountPercent}% off (limit ${created.usageLimit})`,
      ip,
    });
    return NextResponse.json({ discount: created }, { status: 201 });
  } catch (error) {
    console.error("Create discount error:", error);
    return NextResponse.json(
      { error: "Unable to create discount code. It may already exist." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const patchLimit = await checkRateLimitAsync(`admin:discounts:${admin.userId}`, {
    limit: 30,
    windowMs: 15 * 60_000,
  });
  if (!patchLimit.allowed) {
    return rateLimitResponse(patchLimit.retryAfterSeconds, "Too many discount changes. Please wait.");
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

    const parsed = patchDiscountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid discount update fields." },
        { status: 400 }
      );
    }

    const updateSet: Record<string, unknown> = {};
    if (typeof parsed.data.isActive === "boolean") {
      updateSet.isActive = parsed.data.isActive;
    }
    if (typeof parsed.data.discountPercent === "number") {
      updateSet.discountPercent = parsed.data.discountPercent;
    }
    if (typeof parsed.data.usageLimit === "number") {
      updateSet.usageLimit = parsed.data.usageLimit;
    }
    if (typeof parsed.data.expiresAt === "string") {
      const parsedExpiry = parseExpiryDate(parsed.data.expiresAt);
      if (!parsedExpiry) {
        return NextResponse.json(
          { error: "Invalid expiration date." },
          { status: 400 }
        );
      }
      updateSet.expiresAt = parsedExpiry;
    }

    await connectDB();
    const updated = await DiscountCode.findByIdAndUpdate(
      parsed.data.id,
      { $set: updateSet },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return NextResponse.json(
        { error: "Discount code not found." },
        { status: 404 }
      );
    }
    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "discount.update",
      resourceType: "DiscountCode",
      resourceId: updated.code,
      summary: `Updated fields: ${Object.keys(updateSet).join(", ")}`,
      ip,
    });
    return NextResponse.json({ discount: updated });
  } catch (error) {
    console.error("Update discount error:", error);
    return NextResponse.json(
      { error: "Failed to update discount." },
      { status: 400 }
    );
  }
}
