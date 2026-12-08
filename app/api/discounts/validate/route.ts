import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import DiscountCode from "@/models/DiscountCode";
import { getSession } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";

const MAX_SUBTOTAL_GHS = 10_000_000;
const RATE_LIMIT_OPTIONS = {
  limit: 15,
  windowMs: 15 * 60_000,
};

const validateDiscountSchema = z.object({
  code: z
    .string({ required_error: "Enter a discount code." })
    .trim()
    .min(1, "Enter a discount code.")
    .max(40, "Discount code is too long."),
  subtotalGHS: z
    .preprocess((val) => {
      if (val === undefined || val === null || val === "") return 0;
      if (typeof val === "number") return val;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
          return Number(trimmed);
        }
      }
      return Number.NaN;
    }, z.number().finite().min(0).max(MAX_SUBTOTAL_GHS))
    .optional()
    .default(0),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rateLimitKey = `discounts:validate:ip:${ip}`;
  const peeked = peekRateLimit(rateLimitKey, RATE_LIMIT_OPTIONS);
  if (!peeked.allowed) {
    return rateLimitResponse(
      peeked.retryAfterSeconds,
      "Too many promo code attempts. Please wait a few minutes and try again."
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

    const parsed = validateDiscountSchema.safeParse(body);
    if (!parsed.success) {
      const subtotalIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "subtotalGHS"
      );
      if (subtotalIssue) {
        return NextResponse.json(
          { error: "Subtotal must be between GHS 0 and GHS 10,000,000." },
          { status: 400 }
        );
      }
      const codeIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "code"
      );
      return NextResponse.json(
        { error: codeIssue?.message || "Enter a discount code." },
        { status: 400 }
      );
    }

    const limit = checkRateLimit(rateLimitKey, RATE_LIMIT_OPTIONS);
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many promo code attempts. Please wait a few minutes and try again."
      );
    }

    const code = parsed.data.code.toUpperCase();
    const subtotalGHS = parsed.data.subtotalGHS;

    await connectDB();
    const doc = await DiscountCode.findOne({ code, isActive: true }).lean();
    if (!doc) {
      return NextResponse.json(
        { error: "Discount code not found or inactive." },
        { status: 404 }
      );
    }
    if (new Date(doc.expiresAt) < new Date()) {
      return NextResponse.json(
        { error: "This discount code has expired." },
        { status: 400 }
      );
    }
    if (doc.usedCount >= doc.usageLimit) {
      return NextResponse.json(
        { error: "This discount code has reached its redemption limit." },
        { status: 400 }
      );
    }

    if (doc.isBirthdayCode || doc.userId) {
      const session = await getSession();
      if (!session) {
        return NextResponse.json(
          {
            error:
              "Sign in to your My SLIDESOL account to apply this birthday code.",
          },
          { status: 403 }
        );
      }
      if (doc.userId && String(doc.userId) !== session.userId) {
        return NextResponse.json(
          {
            error:
              "Sign in to the eligible My SLIDESOL account to apply this birthday code.",
          },
          { status: 403 }
        );
      }
    }

    const discountGHS = Math.round((subtotalGHS * doc.discountPercent) / 100);
    return NextResponse.json({
      valid: true,
      code: doc.code,
      discountPercent: doc.discountPercent,
      discountGHS,
      isBirthdayCode: doc.isBirthdayCode,
    });
  } catch (error) {
    console.error("Discount validate error:", error);
    return NextResponse.json(
      { error: "Unable to verify discount code right now." },
      { status: 500 }
    );
  }
}
