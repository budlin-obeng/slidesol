import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import { getSession } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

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
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many tracking lookups. Please wait a few minutes and try again."
    );
  }

  try {
    let body: { orderNumber?: unknown; contact?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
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
        { status: 400 }
      );
    }

    await connectDB();
    const order = await Order.findOne({ orderNumber }).lean();
    if (!order) {
      return NextResponse.json({ error: NOT_FOUND_MESSAGE }, { status: 404 });
    }

    const sessionMatch = Boolean(
      session && order.userId && String(order.userId) === session.userId
    );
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
      return NextResponse.json({ error: NOT_FOUND_MESSAGE }, { status: 404 });
    }

    return NextResponse.json({
      order: {
        orderNumber: order.orderNumber,
        deliveryMethod: order.deliveryMethod || "delivery",
        pickupStore: order.pickupStore || "",
        courier: order.courier,
        trackingNumber: order.trackingNumber,
        estimatedDelivery: order.estimatedDelivery,
        trackingTimeline: order.trackingTimeline,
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
    });
  } catch (error) {
    console.error("Track lookup error:", error);
    return NextResponse.json(
      { error: "Unable to look up tracking details right now." },
      { status: 500 }
    );
  }
}
