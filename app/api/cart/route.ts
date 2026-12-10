import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import Cart, { CART_TTL_MS, ICartItem } from "@/models/Cart";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const cartItemSchema = z.object({
  productId: z.string().trim().min(1).max(64),
  productCode: z.string().trim().min(1).max(32),
  slug: z.string().trim().min(1).max(160),
  name: z.string().trim().min(1).max(200),
  image: z.string().trim().min(1).max(500),
  color: z.string().trim().min(1).max(60),
  size: z.string().trim().min(1).max(16),
  priceGHS: z.number().finite().min(0).max(1_000_000),
  quantity: z.number().int().min(1).max(20),
});

const putCartSchema = z.object({
  items: z.array(cartItemSchema).max(25),
  email: z.string().trim().email().max(254).optional(),
});

function areCartItemsEqual(
  existing: ICartItem[] | undefined,
  incoming: ICartItem[]
): boolean {
  if (!existing || existing.length !== incoming.length) {
    return false;
  }
  for (let i = 0; i < existing.length; i++) {
    const a = existing[i];
    const b = incoming[i];
    if (
      a.productId !== b.productId ||
      a.productCode !== b.productCode ||
      a.slug !== b.slug ||
      a.name !== b.name ||
      a.image !== b.image ||
      a.color !== b.color ||
      a.size !== b.size ||
      a.priceGHS !== b.priceGHS ||
      a.quantity !== b.quantity
    ) {
      return false;
    }
  }
  return true;
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { items: [] },
        { headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    await connectDB();
    const cart = await Cart.findOne({ userId: session.userId }).lean();

    return NextResponse.json(
      { items: cart?.items ?? [] },
      { headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Load cart error:", error);
    return NextResponse.json(
      { error: "Unable to load saved cart." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const parsed = putCartSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cart payload." },
        { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const { items, email } = parsed.data;
    const session = await getSession();
    const nextExpiresAt = new Date(Date.now() + CART_TTL_MS);

    if (session) {
      await connectDB();
      const resolvedEmail =
        (email || session.email || "").trim().toLowerCase() || undefined;
      const existing = await Cart.findOne({ userId: session.userId }).lean();
      const itemsChanged = !existing || !areCartItemsEqual(existing.items, items);

      const updateFields: {
        userId: string;
        email?: string;
        items: ICartItem[];
        expiresAt: Date;
        recoveryEmailSentAt?: null;
      } = {
        userId: session.userId,
        items,
        expiresAt: nextExpiresAt,
      };
      if (resolvedEmail) {
        updateFields.email = resolvedEmail;
      }
      if (itemsChanged) {
        updateFields.recoveryEmailSentAt = null;
      }

      const updated = await Cart.findOneAndUpdate(
        { userId: session.userId },
        { $set: updateFields },
        { upsert: true, new: true }
      ).lean();

      return NextResponse.json(
        { items: updated?.items ?? items },
        { headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    if (!email) {
      return NextResponse.json(
        { error: "Sign in or provide a valid email address to save your cart." },
        { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(`cart:guest:ip:${ip}`, {
      limit: 30,
      windowMs: 15 * 60_000,
    });
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many cart save requests. Please try again shortly."
      );
    }

    await connectDB();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await Cart.findOne({
      email: normalizedEmail,
      userId: { $exists: false },
    }).lean();
    const itemsChanged = !existing || !areCartItemsEqual(existing.items, items);

    const updateFields: {
      email: string;
      items: ICartItem[];
      expiresAt: Date;
      recoveryEmailSentAt?: null;
    } = {
      email: normalizedEmail,
      items,
      expiresAt: nextExpiresAt,
    };
    if (itemsChanged) {
      updateFields.recoveryEmailSentAt = null;
    }

    const updated = await Cart.findOneAndUpdate(
      { email: normalizedEmail, userId: { $exists: false } },
      { $set: updateFields },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json(
      { items: updated?.items ?? items },
      { headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Save cart error:", error);
    return NextResponse.json(
      { error: "Unable to save cart." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}

export async function DELETE() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    await connectDB();
    await Cart.deleteOne({ userId: session.userId });

    return NextResponse.json(
      { cleared: true, items: [] },
      { headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Clear cart error:", error);
    return NextResponse.json(
      { error: "Unable to clear saved cart." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}
