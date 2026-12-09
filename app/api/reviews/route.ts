import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import Review from "@/models/Review";
import Order from "@/models/Order";
import { getSession } from "@/lib/auth";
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

export async function GET(request: NextRequest) {
  const productCode = (request.nextUrl.searchParams.get("productCode") || "")
    .toUpperCase()
    .trim();

  try {
    await connectDB();
    const query = productCode ? { productCode } : {};
    const dbReviews = await Review.find(query)
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    const reviews = dbReviews.map((d) => ({
      _id: String(d._id),
      productCode: d.productCode,
      authorName: d.authorName,
      location: d.location,
      rating: d.rating,
      title: d.title || "",
      comment: d.comment,
      verifiedPurchase: Boolean(d.verifiedPurchase),
      createdAt: new Date(d.createdAt).toISOString(),
    }));

    const avgRating =
      reviews.length > 0
        ? Number(
            (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(
              1
            )
          )
        : 0;

    return NextResponse.json({
      reviews,
      averageRating: avgRating,
      totalCount: reviews.length,
    });
  } catch (error) {
    console.error("Load reviews error:", error);
    return NextResponse.json(
      { error: "Reviews temporarily unavailable." },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Please sign in to write a review." },
      { status: 401 }
    );
  }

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
      {
        error:
          "Please provide your name, rating (1–5), and a short review comment.",
      },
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
    const normalizedCode = parsed.data.productCode.toUpperCase();
    const authorName = parsed.data.authorName;

    const productExists = await Product.exists({ productCode: normalizedCode });
    if (!productExists) {
      return NextResponse.json(
        { error: "Slipper not found." },
        { status: 404 }
      );
    }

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

    const paidOrder = await Order.exists({
      userId: session.userId,
      "payment.status": "Paid",
      "items.productCode": normalizedCode,
    });
    const verifiedPurchase = Boolean(paidOrder);

    const created = await Review.create({
      productCode: normalizedCode,
      userId: session.userId,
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
      {
        error: "Unable to publish review right now. Please try again shortly.",
      },
      { status: 500 }
    );
  }
}
