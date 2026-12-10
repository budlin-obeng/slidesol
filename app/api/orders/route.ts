import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import DiscountCode from "@/models/DiscountCode";
import { getSession, requireAdminSession, SessionPayload } from "@/lib/auth";
import {
  calculateShipping,
  canonicalizeGhanaRegion,
  GHANA_PICKUP_STORES,
  SUPPORTED_COUNTRIES,
} from "@/lib/shipping";
import { CURRENCIES, CurrencyCode } from "@/lib/currency";
import {
  buildInitialTimeline,
  CartValidationError,
  generateOrderNumber,
  validateAndPriceCart,
} from "@/lib/inventory";
import { isPlaceholderValue } from "@/lib/notifications";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { scoreOrderFraud } from "@/lib/fraud";
import { logSecurityAlert } from "@/lib/logger";

function isClerkSession(session: SessionPayload): boolean {
  return (session as SessionPayload & { provider?: string }).provider === "clerk";
}

const PICKUP_STORE_MAP = new Map<string, string>(
  GHANA_PICKUP_STORES.map((store) => [store.toLowerCase(), store])
);

const SUPPORTED_COUNTRY_SET = new Set(
  SUPPORTED_COUNTRIES.filter((c) => c !== "Other International").map((c) =>
    c.toLowerCase()
  )
);

const CLEAN_COUNTRY_REGEX = /^\p{L}[\p{L}\p{M}\s.'-]{1,59}$/u;

function isValidCustomerPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!/^[0-9+\s()-]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

function sanitizeGiftNote(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

const createOrderSchema = z.object({
  customer: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z
      .string()
      .trim()
      .min(9, "Please provide a valid phone number (at least 9 digits).")
      .max(30, "Please provide a valid phone number (up to 15 digits).")
      .refine(
        isValidCustomerPhone,
        "Please provide a valid phone number with 9 to 15 digits."
      ),
    whatsapp: z
      .string()
      .trim()
      .max(30, "Please provide a valid WhatsApp number (up to 15 digits).")
      .optional()
      .default("")
      .refine(
        (val) => !val || isValidCustomerPhone(val),
        "Please provide a valid WhatsApp number with 9 to 15 digits."
      ),
  }),
  deliveryMethod: z.enum(["delivery", "pickup"]).optional().default("delivery"),
  pickupStore: z.string().trim().max(140).optional().default(""),
  shippingAddress: z.object({
    country: z.string().trim().min(2).max(80),
    customCountry: z.string().trim().max(80).optional().default(""),
    region: z.string().trim().max(80).optional().default(""),
    city: z.string().trim().max(100).optional().default(""),
    landmarkOrGps: z.string().trim().max(200).optional().default(""),
    streetAddress: z.string().trim().max(200).optional().default(""),
    postalCode: z.string().trim().max(30).optional().default(""),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(64),
        productCode: z.string().trim().max(32).optional(),
        color: z.string().trim().min(1).max(60),
        size: z.string().trim().min(1).max(16),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(25),
  discountCode: z.string().trim().max(40).optional().default(""),
  giftNote: z.string().trim().max(180).optional().default(""),
  turnstileToken: z.string().trim().max(2048).optional().default(""),
  displayCurrency: z.enum(["GHS", "USD", "GBP", "EUR"]).optional().default("GHS"),
});

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  try {
    await connectDB();
    const scope = request.nextUrl.searchParams.get("scope");

    if (scope === "admin") {
      const admin = await requireAdminSession();
      if (!admin) {
        return NextResponse.json(
          { error: "Admin access required." },
          { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
        );
      }
      const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 200);
      const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 200, 1), 500);
      const rawPage = Number(request.nextUrl.searchParams.get("page") || 1);
      const page = Math.max(Number.isFinite(rawPage) ? Math.floor(rawPage) : 1, 1);

      const orders = await Order.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();
      return NextResponse.json({ orders }, { headers: NO_STORE_PRIVATE_HEADERS });
    }

    // Scope customer orders to authenticated userId (plus verified Clerk email for guest-to-account continuity)
    const customerQuery =
      isClerkSession(session) && session.email
        ? {
            $or: [
              { userId: session.userId },
              { "customer.email": session.email.toLowerCase() },
            ],
          }
        : { userId: session.userId };

    const orders = await Order.find(customerQuery)
      .select("-notifications -fraudCheck")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({ orders }, { headers: NO_STORE_PRIVATE_HEADERS });
  } catch (error) {
    console.error("Load orders error:", error);
    return NextResponse.json(
      { error: "Failed to load orders." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`orders:create:ip:${ip}`, {
    limit: 15,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many checkout requests. Please wait a few minutes before trying again."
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

    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      const phoneIssue = parsed.error.issues.find(
        (issue) =>
          issue.path[0] === "customer" &&
          (issue.path[1] === "phone" || issue.path[1] === "whatsapp")
      );
      return NextResponse.json(
        {
          error:
            phoneIssue?.message ||
            "Please complete all required customer and delivery fields.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const rawCountry = data.shippingAddress.country.trim();
    const customCountry = data.shippingAddress.customCountry.trim();

    let resolvedCountry = rawCountry;
    if (rawCountry.toLowerCase() === "other international") {
      if (customCountry.length < 2) {
        return NextResponse.json(
          { error: "Please specify your destination country name." },
          { status: 400 }
        );
      }
      if (customCountry.toLowerCase() === "ghana") {
        return NextResponse.json(
          { error: "Please select Ghana as your country for domestic delivery." },
          { status: 400 }
        );
      }
      resolvedCountry = customCountry;
    }

    const isSupportedCountry =
      SUPPORTED_COUNTRY_SET.has(resolvedCountry.toLowerCase()) ||
      CLEAN_COUNTRY_REGEX.test(resolvedCountry);
    if (!isSupportedCountry) {
      return NextResponse.json(
        { error: "Please provide a valid destination country." },
        { status: 400 }
      );
    }

    const isGhana = resolvedCountry.toLowerCase() === "ghana";
    const deliveryMethod = data.deliveryMethod === "pickup" ? "pickup" : "delivery";

    if (deliveryMethod === "pickup" && !isGhana) {
      return NextResponse.json(
        { error: "In-Store Pickup is available for Ghana orders only." },
        { status: 400 }
      );
    }

    const isPickup = isGhana && deliveryMethod === "pickup";
    let canonicalRegion = data.shippingAddress.region.trim();
    let resolvedCity = data.shippingAddress.city.trim();
    let resolvedPickupStore = "";

    if (isPickup) {
      resolvedCountry = "Ghana";
      const requestedStore = data.pickupStore.trim();
      const matchedStore = requestedStore
        ? PICKUP_STORE_MAP.get(requestedStore.toLowerCase())
        : undefined;
      if (!matchedStore) {
        return NextResponse.json(
          {
            error: `Please select a valid SLIDESOL Ghana pickup showroom (${GHANA_PICKUP_STORES.join(", ")}).`,
          },
          { status: 400 }
        );
      }
      resolvedPickupStore = matchedStore;
      resolvedCity = resolvedPickupStore;
      canonicalRegion =
        resolvedPickupStore.toLowerCase().includes("kumasi") ||
        resolvedPickupStore.toLowerCase().includes("ashanti")
          ? "Ashanti"
          : "Greater Accra";
    } else if (isGhana) {
      const matchedRegion = canonicalizeGhanaRegion(canonicalRegion);
      if (
        !matchedRegion ||
        resolvedCity.length < 2 ||
        !data.shippingAddress.landmarkOrGps.trim()
      ) {
        return NextResponse.json(
          {
            error:
              "For Ghana deliveries, please select a valid Ghana Region and provide your City and Landmark or GhanaPost GPS.",
          },
          { status: 400 }
        );
      }
      resolvedCountry = "Ghana";
      canonicalRegion = matchedRegion;
    } else {
      if (
        resolvedCity.length < 2 ||
        !data.shippingAddress.streetAddress.trim() ||
        !data.shippingAddress.postalCode.trim()
      ) {
        return NextResponse.json(
          {
            error:
              "For international DHL deliveries, please provide City, Street Address, and Postal/ZIP code.",
          },
          { status: 400 }
        );
      }
    }

    // Fail closed before persisting any order if Paystack is not configured
    const paystackKey = (process.env.PAYSTACK_SECRET_KEY || "").trim();
    if (!paystackKey || isPlaceholderValue(paystackKey)) {
      return NextResponse.json(
        {
          error:
            "Online payment checkout is temporarily unavailable. Please try again shortly or contact SLIDESOL Client Services.",
        },
        { status: 503 }
      );
    }

    await connectDB();
    const session = await getSession();

    if (!session) {
      const turnstile = await verifyTurnstileToken(data.turnstileToken, ip);
      if (!turnstile.ok) {
        return NextResponse.json(
          { error: turnstile.error || "Human verification failed." },
          { status: 400 }
        );
      }
    }

    const oneHourAgo = new Date(Date.now() - 60 * 60_000);
    const normalizedEmail = data.customer.email.trim().toLowerCase();
    const recentPendingCount = await Order.countDocuments({
      "payment.status": "Pending",
      createdAt: { $gte: oneHourAgo },
      $or: [
        { "customer.email": normalizedEmail },
        { "customer.phone": data.customer.phone.trim() },
      ],
    });
    if (recentPendingCount >= 5) {
      return NextResponse.json(
        {
          error:
            "You have several pending checkout attempts. Please complete an existing order or wait before creating another.",
        },
        { status: 429 }
      );
    }

    const rawIdempotencyKey = (
      request.headers.get("idempotency-key") || ""
    ).trim();
    const idempotencyKey =
      rawIdempotencyKey.length >= 8 && rawIdempotencyKey.length <= 128
        ? rawIdempotencyKey
        : "";

    if (idempotencyKey) {
      const existingOrder = await Order.findOne({ idempotencyKey }).lean();
      if (existingOrder) {
        const sameSession = Boolean(
          session?.userId &&
            existingOrder.userId &&
            String(existingOrder.userId) === session.userId
        );
        const sameEmail =
          existingOrder.customer.email.toLowerCase() ===
          data.customer.email.toLowerCase();

        if (sameSession || sameEmail) {
          return NextResponse.json(
            {
              orderNumber: existingOrder.orderNumber,
              paystackReference: existingOrder.payment.paystackReference,
              paymentStatus: existingOrder.payment.status,
              idempotentReplay: true,
              paystackConfigured: true,
            },
            { status: 200 }
          );
        }

        return NextResponse.json(
          { error: "Idempotency key already used by another order." },
          { status: 409 }
        );
      }
    }

    const { pricedItems, subtotalGHS } = await validateAndPriceCart(data.items);

    let discountGHS = 0;
    let appliedCode = "";

    if (data.discountCode) {
      const codeDoc = await DiscountCode.findOne({
        code: data.discountCode.toUpperCase(),
        isActive: true,
      });

      if (!codeDoc) {
        return NextResponse.json(
          { error: "Discount code is invalid or inactive." },
          { status: 400 }
        );
      }
      if (new Date(codeDoc.expiresAt) < new Date()) {
        return NextResponse.json(
          { error: "This discount code has expired." },
          { status: 400 }
        );
      }
      if (codeDoc.usedCount >= codeDoc.usageLimit) {
        return NextResponse.json(
          { error: "This discount code has reached its usage limit." },
          { status: 400 }
        );
      }
      if (codeDoc.isBirthdayCode || codeDoc.userId) {
        if (!session) {
          return NextResponse.json(
            {
              error:
                "Please sign in to your My SLIDESOL account to apply this birthday discount code.",
            },
            { status: 403 }
          );
        }
        if (codeDoc.userId && String(codeDoc.userId) !== session.userId) {
          return NextResponse.json(
            {
              error:
                "This birthday discount code is tied to a specific My SLIDESOL account. Please sign in with the eligible account.",
            },
            { status: 403 }
          );
        }
      }

      discountGHS = Math.round((subtotalGHS * codeDoc.discountPercent) / 100);
      appliedCode = codeDoc.code;
    }

    const quote = calculateShipping({
      country: resolvedCountry,
      region: canonicalRegion,
      city: resolvedCity,
      deliveryMethod: isPickup ? "pickup" : "delivery",
      pickupStore: isPickup ? resolvedPickupStore : undefined,
    });

    const totalGHS = Math.max(0, subtotalGHS - discountGHS + quote.feeGHS);
    if (!Number.isFinite(totalGHS) || totalGHS < 1) {
      return NextResponse.json(
        {
          error:
            "Order total must be at least GHS 1.00 after discounts to complete online payment.",
        },
        { status: 400 }
      );
    }
    const currencyCode = data.displayCurrency as CurrencyCode;
    const exchangeRateUsed = CURRENCIES[currencyCode]?.rateFromGHS ?? 1;

    // Generate unique order number and Paystack reference
    let orderNumber = generateOrderNumber();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await Order.exists({ orderNumber });
      if (!exists) break;
      orderNumber = generateOrderNumber();
    }

    const paystackReference = `SLD_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;

    const sanitizedShippingAddress = {
      country: resolvedCountry,
      region: isGhana ? canonicalRegion : data.shippingAddress.region.trim(),
      city: resolvedCity,
      landmarkOrGps: isPickup ? "" : data.shippingAddress.landmarkOrGps.trim(),
      streetAddress: isPickup ? "" : data.shippingAddress.streetAddress.trim(),
      postalCode: isPickup ? "" : data.shippingAddress.postalCode.trim(),
    };

    const initialTimeline = buildInitialTimeline(quote.courier).map((entry) =>
      isPickup && entry.stage === "Order Confirmed"
        ? {
            ...entry,
            note: `Order placed for In-Store Pickup (${resolvedPickupStore}).`,
          }
        : entry
    );

    const sanitizedGiftNote = sanitizeGiftNote(data.giftNote || "");

    const totalPairs = pricedItems.reduce((sum, item) => sum + item.quantity, 0);
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [priorPaidCount, recentFailedOrders] = await Promise.all([
      Order.countDocuments({
        "customer.email": normalizedEmail,
        "payment.status": "Paid",
      }),
      Order.countDocuments({
        "customer.email": normalizedEmail,
        "payment.status": "Failed",
        createdAt: { $gte: twentyFourHoursAgo },
      }),
    ]);

    const fraudCheck = scoreOrderFraud({
      totalGHS,
      totalPairs,
      isFirstTimeCustomer: priorPaidCount === 0,
      isInternationalDhl: !isGhana && quote.courier === "DHL",
      recentFailedOrders,
    });

    let order;
    try {
      order = await Order.create({
        orderNumber,
        userId: session?.userId,
        customer: {
          fullName: data.customer.fullName,
          email: data.customer.email.toLowerCase(),
          phone: data.customer.phone,
          whatsapp: data.customer.whatsapp || data.customer.phone,
        },
        shippingAddress: sanitizedShippingAddress,
        deliveryMethod: isPickup ? "pickup" : "delivery",
        pickupStore: resolvedPickupStore,
        courier: quote.courier,
        trackingNumber: "",
        estimatedDelivery: quote.estimatedDelivery,
        trackingTimeline: initialTimeline,
        items: pricedItems,
        pricing: {
          subtotalGHS,
          discountGHS,
          discountCode: appliedCode,
          shippingFeeGHS: quote.feeGHS,
          totalGHS,
          displayCurrency: currencyCode,
          exchangeRateUsed,
        },
        payment: {
          status: "Pending",
          paystackReference,
          channel: "",
        },
        giftNote: sanitizedGiftNote,
        fraudCheck,
        ...(idempotencyKey ? { idempotencyKey } : {}),
        inventoryDecremented: false,
      });

      if (fraudCheck.level === "review") {
        logSecurityAlert("order_fraud_review_flagged", {
          orderNumber: order.orderNumber,
          email: normalizedEmail,
          totalGHS,
          totalPairs,
          courier: quote.courier,
          country: resolvedCountry,
          score: fraudCheck.score,
          reasons: fraudCheck.reasons,
        });
      }
    } catch (createErr: unknown) {
      const mongoErr = createErr as {
        code?: number;
        keyPattern?: Record<string, unknown>;
      };
      if (
        idempotencyKey &&
        mongoErr?.code === 11000 &&
        mongoErr.keyPattern?.idempotencyKey
      ) {
        const existingOrder = await Order.findOne({ idempotencyKey }).lean();
        if (existingOrder) {
          const sameSession = Boolean(
            session?.userId &&
              existingOrder.userId &&
              String(existingOrder.userId) === session.userId
          );
          const sameEmail =
            existingOrder.customer.email.toLowerCase() ===
            data.customer.email.toLowerCase();
          if (sameSession || sameEmail) {
            return NextResponse.json(
              {
                orderNumber: existingOrder.orderNumber,
                paystackReference: existingOrder.payment.paystackReference,
                paymentStatus: existingOrder.payment.status,
                idempotentReplay: true,
                paystackConfigured: true,
              },
              { status: 200 }
            );
          }
          return NextResponse.json(
            { error: "Idempotency key already used by another order." },
            { status: 409 }
          );
        }
      }
      throw createErr;
    }

    // Initialize Paystack transaction in GHS (pesewas = GHS * 100)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const callbackUrl = `${siteUrl}/checkout/callback?reference=${encodeURIComponent(paystackReference)}&orderNumber=${encodeURIComponent(orderNumber)}`;

    let initRes: Response;
    let initJson: {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string };
    };
    try {
      initRes = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${paystackKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: order.customer.email,
          amount: Math.round(order.pricing.totalGHS * 100),
          currency: "GHS",
          reference: paystackReference,
          callback_url: callbackUrl,
          channels: ["mobile_money", "card"],
          metadata: {
            orderNumber: order.orderNumber,
            courier: order.courier,
            customerName: order.customer.fullName,
          },
        }),
        signal: AbortSignal.timeout(10_000),
      });
      initJson = await initRes.json();
    } catch (paystackErr) {
      console.error("Paystack initialize network error:", paystackErr);
      await Order.updateOne(
        { _id: order._id, "payment.status": "Pending" },
        { $set: { "payment.status": "Failed" } }
      );
      return NextResponse.json(
        { error: "Unable to reach payment gateway. Please try again shortly." },
        { status: 502 }
      );
    }

    if (!initRes.ok || !initJson?.status || !initJson?.data?.authorization_url) {
      await Order.updateOne(
        { _id: order._id, "payment.status": "Pending" },
        { $set: { "payment.status": "Failed" } }
      );
      return NextResponse.json(
        { error: "Unable to initialize payment transaction. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        orderNumber: order.orderNumber,
        paystackReference,
        authorizationUrl: initJson.data.authorization_url,
        accessCode: initJson.data.access_code,
        paystackConfigured: true,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof CartValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Create order error:", error);
    return NextResponse.json(
      { error: "Unable to complete checkout right now. Please try again." },
      { status: 500 }
    );
  }
}
