import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import { getSession, SessionPayload } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
  recordRateLimitHit,
} from "@/lib/rate-limit";

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const ORDER_LOCKOUT_OPTIONS = {
  limit: 5,
  windowMs: 15 * 60_000,
};

function isClerkSession(session: SessionPayload): boolean {
  return (session as SessionPayload & { provider?: string }).provider === "clerk";
}

function normalizePhone(v: string) {
  return v.replace(/[^0-9]/g, "");
}

const NOT_FOUND_MESSAGE =
  "No matching order was found. Check your order number and email or phone number.";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`track:ip:${ip}`, {
    limit: 20,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    const res = rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many tracking lookups. Please wait a few minutes and try again."
    );
    res.headers.set("Cache-Control", "no-store, private");
    return res;
  }

  try {
    let body: { orderNumber?: unknown; contact?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const orderNumber = String(body?.orderNumber || "")
      .replace(/\s+/g, "")
      .toUpperCase();
    const contact = String(body?.contact || "").trim();

    const session = await getSession();

    if (!orderNumber || (!contact && !session)) {
      return NextResponse.json(
        {
          error:
            "Enter both your SLIDESOL order number and email or phone number.",
        },
        { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const orderLockKey = `track:order:${orderNumber}`;
    const orderLockPeek = peekRateLimit(orderLockKey, ORDER_LOCKOUT_OPTIONS);
    if (!orderLockPeek.allowed) {
      const res = rateLimitResponse(
        orderLockPeek.retryAfterSeconds,
        "Too many failed lookup attempts for this order number. Please wait 15 minutes and try again."
      );
      res.headers.set("Cache-Control", "no-store, private");
      return res;
    }

    await connectDB();
    const order = await Order.findOne({ orderNumber }).lean();
    if (!order) {
      recordRateLimitHit(orderLockKey, ORDER_LOCKOUT_OPTIONS);
      return NextResponse.json(
        { error: NOT_FOUND_MESSAGE },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const sessionMatchByUserId = Boolean(
      session && order.userId && String(order.userId) === session.userId
    );
    const sessionMatchByClerkEmail = Boolean(
      session &&
        isClerkSession(session) &&
        session.email &&
        order.customer.email.toLowerCase() === session.email.toLowerCase()
    );
    const sessionMatch = sessionMatchByUserId || sessionMatchByClerkEmail;

    const emailMatch =
      Boolean(contact) &&
      order.customer.email.toLowerCase() === contact.toLowerCase();

    const isPhoneLikeContact = /^[+\d\s().-]+$/.test(contact);
    const phoneDigits = isPhoneLikeContact ? normalizePhone(contact) : "";
    const storedPhone = normalizePhone(order.customer.phone || "");
    const storedWhatsApp = normalizePhone(order.customer.whatsapp || "");
    const phoneMatch =
      isPhoneLikeContact &&
      phoneDigits.length >= 9 &&
      ((storedPhone.length >= 9 &&
        storedPhone.endsWith(phoneDigits.slice(-9))) ||
        (storedWhatsApp.length >= 9 &&
          storedWhatsApp.endsWith(phoneDigits.slice(-9))));

    if (!sessionMatch && !emailMatch && !phoneMatch) {
      recordRateLimitHit(orderLockKey, ORDER_LOCKOUT_OPTIONS);
      return NextResponse.json(
        { error: NOT_FOUND_MESSAGE },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        order: {
          orderNumber: order.orderNumber,
          deliveryMethod: order.deliveryMethod || "delivery",
          pickupStore: order.pickupStore || "",
          courier: order.courier,
          trackingNumber: order.trackingNumber,
          estimatedDelivery: order.estimatedDelivery,
          trackingTimeline: order.trackingTimeline,
          oversoldRefundRequired: Boolean(order.oversoldRefundRequired),
          shippingAddress: {
            country: order.shippingAddress.country,
            region: order.shippingAddress.region,
            city: order.shippingAddress.city,
          },
          items: order.items,
          pricing: order.pricing,
          payment: {
            status: order.payment.status,
            channel: order.payment.channel,
          },
          createdAt: order.createdAt,
        },
      },
      { headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Track lookup error:", error);
    return NextResponse.json(
      { error: "Unable to look up tracking details right now." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}
