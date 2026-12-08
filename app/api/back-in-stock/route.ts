import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Product from "@/models/Product";
import BackInStockAlert from "@/models/BackInStockAlert";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

const schema = z.object({
  productCode: z.string().trim().min(3).max(24),
  productName: z.string().trim().min(2).max(120).optional(),
  color: z.string().trim().min(1).max(60),
  size: z.string().trim().min(1).max(12),
  email: z.string().trim().email().max(160),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`restock:${ip}`, {
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many alert requests. Please try again later."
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

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid email address to receive restock alerts." },
      { status: 400 }
    );
  }

  try {
    await connectDB();
    const data = parsed.data;
    const normalizedCode = data.productCode.toUpperCase();
    const normalizedEmail = data.email.toLowerCase();
    const requestedColor = data.color.toLowerCase();
    const requestedSize = data.size.toLowerCase();

    const product = await Product.findOne({ productCode: normalizedCode }).lean();
    if (!product) {
      return NextResponse.json(
        { error: "Slipper not found." },
        { status: 404 }
      );
    }

    const variant = product.variants.find(
      (v) => v.colorName.trim().toLowerCase() === requestedColor
    );
    if (!variant) {
      return NextResponse.json(
        { error: "Selected colorway was not found for this slipper." },
        { status: 404 }
      );
    }

    const sizeEntry = variant.sizes.find(
      (s) => s.size.trim().toLowerCase() === requestedSize
    );
    if (!sizeEntry) {
      return NextResponse.json(
        { error: "Selected size was not found for this slipper." },
        { status: 404 }
      );
    }

    if (sizeEntry.stock > 0) {
      return NextResponse.json(
        { error: "This size is currently in stock." },
        { status: 400 }
      );
    }

    await BackInStockAlert.findOneAndUpdate(
      {
        productCode: product.productCode,
        color: variant.colorName,
        size: sizeEntry.size,
        email: normalizedEmail,
      },
      {
        $set: {
          productName: product.name,
          notified: false,
        },
      },
      { upsert: true, new: true }
    );

    return NextResponse.json(
      {
        subscribed: true,
        message: `You will be notified at ${normalizedEmail} once EU ${sizeEntry.size} is back in stock.`,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to save your restock alert right now. Please try again shortly." },
      { status: 503 }
    );
  }
}
