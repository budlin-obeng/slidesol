import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import Review from "@/models/Review";
import Order from "@/models/Order";
import { getSession } from "@/lib/auth";
import { SITE_CONFIG } from "@/lib/site-config";
import {
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
  recordRateLimitHit,
} from "@/lib/rate-limit";

const createReviewSchema = z.object({
  productCode: z.string().trim().min(3).max(24),
  authorName: z.string().trim().min(2).max(80),
  location: z.string().trim().max(80).optional().default("Accra, Ghana"),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(""),
  comment: z.string().trim().min(8).max(1000),
});

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request: NextRequest) {
  const productCode = (request.nextUrl.searchParams.get("productCode") || "")
    .toUpperCase()
    .trim();

  const seededForProduct = SITE_CONFIG.reviews
    .filter((r) => !productCode || r.productCode === productCode)
    .map((r) => ({
      _id: r.id,
      productCode: r.productCode,
      authorName: r.author,
      location: r.location,
      rating: r.rating,
      title: "",
      comment: r.quote,
      verifiedPurchase: r.verified,
      createdAt: "2026-11-15T12:00:00.000Z",
    }));

  try {
    await connectDB();
    const query = productCode ? { productCode } : {};
    const dbReviews = await Review.find(query).sort({ createdAt: -1 }).limit(30).lean();
    const merged = [
      ...dbReviews.map((d) => ({
        _id: String(d._id),
        productCode: d.productCode,
        authorName: d.authorName,
        location: d.location,
        rating: d.rating,
        title: d.title || "",
        comment: d.comment,
        verifiedPurchase: Boolean(d.verifiedPurchase),
        createdAt: new Date(d.createdAt).toISOString(),
      })),
      ...seededForProduct,
    ];

    const avgRating =
      merged.length > 0
        ? Number(
            (merged.reduce((s, r) => s + r.rating, 0) / merged.length).toFixed(1)
          )
        : 0;

    return NextResponse.json({
      reviews: merged,
      averageRating: avgRating,
      totalCount: merged.length,
    });
  } catch {
    const avgRating =
      seededForProduct.length > 0
        ? Number(
            (
              seededForProduct.reduce((s, r) => s + r.rating, 0) /
              seededForProduct.length
            ).toFixed(1)
          )
        : 0;
    return NextResponse.json({
      reviews: seededForProduct,
      averageRating: avgRating,
      totalCount: seededForProduct.length,
    });
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rateLimitKey = `reviews:${ip}`;
  const rateLimitOptions = {
    limit: 10,
    windowMs: 15 * 60 * 1000,
  };

  const peek = peekRateLimit(rateLimitKey, rateLimitOptions);
  if (!peek.allowed) {
    return rateLimitResponse(
      peek.retryAfterSeconds,
      "Too many review submissions. Please try again shortly."
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = createReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide your name, rating (1–5), and a short review comment." },
      { status: 400 }
    );
  }

  const limit = recordRateLimitHit(rateLimitKey, rateLimitOptions);
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many review submissions. Please try again shortly."
    );
  }

  try {
    await connectDB();
    const session = await getSession();
    const normalizedCode = parsed.data.productCode.toUpperCase();
    const authorName = parsed.data.authorName;

    const productExists = await Product.exists({ productCode: normalizedCode });
    if (!productExists) {
      return NextResponse.json(
        { error: "Slipper not found." },
        { status: 404 }
      );
    }

    if (session?.userId) {
      const existingReview = await Review.exists({
        productCode: normalizedCode,
        userId: session.userId,
      });
      if (existingReview) {
        return NextResponse.json(
          { error: "You have already submitted a review for this slipper." },
          { status: 409 }
        );
      }
    } else {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const duplicateGuest = await Review.exists({
        productCode: normalizedCode,
        authorName: { $regex: `^${escapeRegExp(authorName)}$`, $options: "i" },
        createdAt: { $gte: since },
      });
      if (duplicateGuest) {
        return NextResponse.json(
          { error: "A review under this name was already submitted recently for this slipper." },
          { status: 409 }
        );
      }
    }

    let verifiedPurchase = false;
    if (session) {
      const paidOrder = await Order.exists({
        userId: session.userId,
        "payment.status": "Paid",
        "items.productCode": normalizedCode,
      });
      verifiedPurchase = Boolean(paidOrder);
    }

    const created = await Review.create({
      productCode: normalizedCode,
      ...(session?.userId ? { userId: session.userId } : {}),
      authorName,
      location: parsed.data.location || "Accra, Ghana",
      rating: parsed.data.rating,
      title: parsed.data.title,
      comment: parsed.data.comment,
      verifiedPurchase,
    });

    return NextResponse.json(
      {
        review: {
          _id: String(created._id),
          productCode: created.productCode,
          authorName: created.authorName,
          location: created.location,
          rating: created.rating,
          title: created.title,
          comment: created.comment,
          verifiedPurchase: created.verifiedPurchase,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const mongoErr = error as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "You have already submitted a review for this slipper." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Unable to publish review right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
