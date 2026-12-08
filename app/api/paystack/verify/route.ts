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

const OVERSOLD_VERIFY_ERROR =
  "Your payment was received, but one or more sizes sold out during checkout. Client Services will contact you immediately for a priority refund or alternative size.";

async function verifyReference(reference: string) {
  const trimmedRef = reference.trim();
  if (!trimmedRef) {
    return NextResponse.json(
      { error: "Missing Paystack reference." },
      { status: 400 }
    );
  }

  const secretKey = (process.env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey || isPlaceholderValue(secretKey)) {
    return NextResponse.json(
      { error: "Payment verification is currently unavailable." },
      { status: 503 }
    );
  }

  try {
    await connectDB();
    const order = await Order.findOne({
      "payment.paystackReference": trimmedRef,
    });
    if (!order) {
      return NextResponse.json(
        { error: "Order not found for this reference." },
        { status: 404 }
      );
    }

    if (order.oversoldRefundRequired) {
      return NextResponse.json({
        verified: false,
        oversold: true,
        error: OVERSOLD_VERIFY_ERROR,
        order: sanitizeOrderReceipt(order),
      });
    }

    if (order.payment.status === "Paid" && order.inventoryDecremented) {
      return NextResponse.json({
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
      return NextResponse.json(
        { error: "Paystack verification could not be completed." },
        { status: 400 }
      );
    }

    const tx = verifyJson.data;
    const txStatus = String(tx.status || "").toLowerCase();
    const txCurrency = String(tx.currency || "").toUpperCase();
    const txAmount = Number(tx.amount);
    const expectedAmountPesewas = Math.round(order.pricing.totalGHS * 100);

    if (
      txStatus === "success" &&
      txCurrency === "GHS" &&
      Number.isFinite(txAmount) &&
      txAmount === expectedAmountPesewas
    ) {
      const { order: finalized, oversold } = await finalizePaidOrder({
        paystackReference: trimmedRef,
        channel: String(tx.channel || "paystack"),
      });

      if (!finalized) {
        return NextResponse.json(
          { error: "Order not found for this reference." },
          { status: 404 }
        );
      }

      if (oversold || finalized.oversoldRefundRequired) {
        return NextResponse.json({
          verified: false,
          oversold: true,
          error: OVERSOLD_VERIFY_ERROR,
          order: sanitizeOrderReceipt(finalized),
        });
      }

      return NextResponse.json({
        verified: true,
        order: sanitizeOrderReceipt(finalized),
      });
    }

    if (PENDING_STATES.has(txStatus)) {
      return NextResponse.json(
        {
          verified: false,
          pending: true,
          status: txStatus,
          error:
            "Payment has not been completed yet. Finish checkout on Paystack or retry shortly.",
          order: sanitizeOrderReceipt(order),
        },
        { status: 202 }
      );
    }

    if (TERMINAL_FAILED_STATES.has(txStatus)) {
      if (order.payment.status === "Pending") {
        order.payment.status = "Failed";
        await order.save();
      }
      return NextResponse.json(
        {
          verified: false,
          error: `Payment was not completed (${txStatus}).`,
        },
        { status: 400 }
      );
    }

    // Amount or currency mismatch on a "success" transaction, or unrecognized state
    console.error(
      `[Paystack Verify Mismatch] order=${order.orderNumber} status=${txStatus} currency=${txCurrency} amount=${txAmount} expected=${expectedAmountPesewas}`
    );
    return NextResponse.json(
      {
        verified: false,
        error: "Transaction verification did not match the order total.",
      },
      { status: 400 }
    );
  } catch (error) {
    console.error("Paystack verification error:", error);
    return NextResponse.json(
      { error: "Unable to verify payment right now. Please try again shortly." },
      { status: 500 }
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
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  return verifyReference(String(body?.reference || ""));
}
