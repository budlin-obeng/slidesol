import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order, { IOrder } from "@/models/Order";
import { finalizePaidOrder } from "@/lib/inventory";
import { isPlaceholderValue } from "@/lib/notifications";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

const TERMINAL_FAILED_STATES = new Set(["failed", "reversed"]);
const PENDING_STATES = new Set([
  "abandoned",
  "pending",
  "ongoing",
  "processing",
  "queued",
]);

function enforceVerifyRateLimit(request: NextRequest): NextResponse | null {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`paystack:verify:ip:${ip}`, {
    limit: 30,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many payment verification attempts. Please wait a few minutes and try again."
    );
  }
  return null;
}

function maskEmail(email: string): string {
  const [local, domain] = (email || "").split("@");
  if (!local || !domain) return "***";
  const prefix = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

function sanitizeOrderReceipt(order: IOrder) {
  return {
    orderNumber: order.orderNumber,
    maskedEmail: maskEmail(order.customer.email),
    deliveryMethod: order.deliveryMethod || "delivery",
    pickupStore: order.pickupStore || "",
    courier: order.courier,
    estimatedDelivery: order.estimatedDelivery,
    oversoldRefundRequired: Boolean(order.oversoldRefundRequired),
    pricing: {
      totalGHS: order.pricing.totalGHS,
    },
    payment: {
      status: order.payment.status,
    },
  };
}

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_PRIVATE_HEADERS });
}

const OVERSOLD_VERIFY_ERROR =
  "Your payment was received, but one or more sizes sold out during checkout. Client Services will contact you immediately for a priority refund or alternative size.";

async function verifyReference(reference: string) {
  const trimmedRef = reference.trim();
  if (!trimmedRef) {
    return jsonNoStore({ error: "Missing Paystack reference." }, 400);
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey || isPlaceholderValue(secretKey)) {
    return jsonNoStore(
      { error: "Payment verification is currently unavailable." },
      503
    );
  }

  try {
    await connectDB();
    const order = await Order.findOne({
      "payment.paystackReference": trimmedRef,
    });
    if (!order) {
      return jsonNoStore({ error: "Order not found for this reference." }, 404);
    }

    if (order.oversoldRefundRequired) {
      return jsonNoStore({
        verified: false,
        oversold: true,
        error: OVERSOLD_VERIFY_ERROR,
        order: sanitizeOrderReceipt(order),
      });
    }

    if (order.payment.status === "Paid" && order.inventoryDecremented) {
      return jsonNoStore({
        verified: true,
        order: sanitizeOrderReceipt(order),
      });
    }

    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(trimmedRef)}`,
      {
        headers: { Authorization: `Bearer ${secretKey}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }
    );
    const verifyJson = await verifyRes.json();

    if (!verifyRes.ok || !verifyJson?.status || !verifyJson?.data) {
      return jsonNoStore(
        { error: "Paystack verification could not be completed." },
        400
      );
    }

    const tx = verifyJson.data;
    const txStatus = String(tx.status || "").toLowerCase();
    const txCurrency = String(tx.currency || "").toUpperCase();
    const txAmount = Number(tx.amount);
    const expectedAmountPesewas = Math.round(order.pricing.totalGHS * 100);
    const txDomain =
      tx.domain !== undefined && tx.domain !== null
        ? String(tx.domain).trim().toLowerCase()
        : "";
    const metaOrderNumber =
      tx.metadata?.orderNumber !== undefined && tx.metadata?.orderNumber !== null
        ? String(tx.metadata.orderNumber).trim().toUpperCase()
        : "";

    const requireLiveDomain =
      secretKey.startsWith("sk_live_") ||
      process.env.STRICT_PRODUCTION_KEYS === "true";
    const domainValid =
      !requireLiveDomain || !txDomain || txDomain === "live";
    const metadataValid =
      !metaOrderNumber ||
      metaOrderNumber === order.orderNumber.toUpperCase();

    if (
      txStatus === "success" &&
      txCurrency === "GHS" &&
      Number.isFinite(txAmount) &&
      txAmount === expectedAmountPesewas &&
      domainValid &&
      metadataValid
    ) {
      const { order: finalized, oversold } = await finalizePaidOrder({
        paystackReference: trimmedRef,
        channel: String(tx.channel || "paystack"),
      });

      if (!finalized) {
        return jsonNoStore(
          { error: "Order not found for this reference." },
          404
        );
      }

      if (oversold || finalized.oversoldRefundRequired) {
        return jsonNoStore({
          verified: false,
          oversold: true,
          error: OVERSOLD_VERIFY_ERROR,
          order: sanitizeOrderReceipt(finalized),
        });
      }

      return jsonNoStore({
        verified: true,
        order: sanitizeOrderReceipt(finalized),
      });
    }

    if (PENDING_STATES.has(txStatus)) {
      return jsonNoStore(
        {
          verified: false,
          pending: true,
          status: txStatus,
          error:
            "Payment has not been completed yet. Finish checkout on Paystack or retry shortly.",
          order: sanitizeOrderReceipt(order),
        },
        202
      );
    }

    if (TERMINAL_FAILED_STATES.has(txStatus)) {
      if (order.payment.status === "Pending") {
        order.payment.status = "Failed";
        await order.save();
      }
      return jsonNoStore(
        {
          verified: false,
          error: `Payment was not completed (${txStatus}).`,
        },
        400
      );
    }

    // Amount, currency, domain, or metadata mismatch on a "success" transaction, or unrecognized state
    console.error(
      `[Paystack Verify Mismatch] order=${order.orderNumber} status=${txStatus} currency=${txCurrency} amount=${txAmount} expected=${expectedAmountPesewas} domain=${txDomain || "n/a"} metaOrder=${metaOrderNumber || "n/a"}`
    );
    return jsonNoStore(
      {
        verified: false,
        error: "Transaction verification did not match the order total.",
      },
      400
    );
  } catch (error) {
    console.error("Paystack verification error:", error);
    return jsonNoStore(
      { error: "Unable to verify payment right now. Please try again shortly." },
      500
    );
  }
}

export async function GET(request: NextRequest) {
  const limited = enforceVerifyRateLimit(request);
  if (limited) return limited;

  const reference = request.nextUrl.searchParams.get("reference") || "";
  return verifyReference(reference);
}

export async function POST(request: NextRequest) {
  const limited = enforceVerifyRateLimit(request);
  if (limited) return limited;

  let body: { reference?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid request payload." }, 400);
  }

  return verifyReference(String(body?.reference || ""));
}
