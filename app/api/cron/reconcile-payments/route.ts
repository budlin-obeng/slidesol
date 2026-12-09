import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import { finalizePaidOrder } from "@/lib/inventory";
import { isPlaceholderValue } from "@/lib/notifications";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const MAX_ORDERS_PER_RUN = 25;
const MIN_PENDING_AGE_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function isAuthorizedCronRequest(
  authHeader: string | null,
  expectedSecret: string
): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided) {
    return false;
  }

  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  const expectedDigest = crypto
    .createHash("sha256")
    .update(expectedSecret)
    .digest();

  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

async function handleReconcile(request: NextRequest) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret || isPlaceholderValue(cronSecret)) {
    return jsonResponse(
      { error: "Cron reconciliation secret is not configured." },
      503
    );
  }

  if (
    !isAuthorizedCronRequest(request.headers.get("authorization"), cronSecret)
  ) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  const paystackSecretKey = (process.env.PAYSTACK_SECRET_KEY || "").trim();
  if (!paystackSecretKey || isPlaceholderValue(paystackSecretKey)) {
    return jsonResponse(
      { error: "Paystack verification is not configured." },
      503
    );
  }

  try {
    await connectDB();

    const now = Date.now();
    const minAgeCutoff = new Date(now - MIN_PENDING_AGE_MS);
    const maxAgeCutoff = new Date(now - MAX_PENDING_AGE_MS);

    const pendingOrders = await Order.find({
      "payment.status": "Pending",
      createdAt: {
        $lte: minAgeCutoff,
        $gte: maxAgeCutoff,
      },
    })
      .sort({ createdAt: 1 })
      .limit(MAX_ORDERS_PER_RUN)
      .select("orderNumber pricing.totalGHS payment.paystackReference")
      .lean();

    let checked = 0;
    let finalized = 0;

    for (const order of pendingOrders) {
      const ref = (order.payment?.paystackReference || "").trim();
      if (!ref) continue;

      checked += 1;

      try {
        const verifyRes = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(ref)}`,
          {
            headers: { Authorization: `Bearer ${paystackSecretKey}` },
            cache: "no-store",
            signal: AbortSignal.timeout(10_000),
          }
        );

        if (!verifyRes.ok) {
          continue;
        }

        const verifyJson = await verifyRes.json();
        if (!verifyJson?.status || !verifyJson?.data) {
          continue;
        }

        const tx = verifyJson.data;
        const txStatus = String(tx.status || "").toLowerCase();
        const txCurrency = String(tx.currency || "").toUpperCase();
        const txAmount = Number(tx.amount);
        const expectedAmountPesewas = Math.round(
          (order.pricing?.totalGHS ?? 0) * 100
        );
        const txDomain =
          tx.domain !== undefined && tx.domain !== null
            ? String(tx.domain).trim().toLowerCase()
            : "";
        const metaOrderNumber =
          tx.metadata?.orderNumber !== undefined &&
          tx.metadata?.orderNumber !== null
            ? String(tx.metadata.orderNumber).trim().toUpperCase()
            : "";

        const domainValid =
          process.env.NODE_ENV !== "production" ||
          !txDomain ||
          txDomain === "live";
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
          const result = await finalizePaidOrder({
            paystackReference: ref,
            channel: String(tx.channel || "paystack"),
          });
          if (result.order && !result.alreadyProcessed && !result.oversold) {
            finalized += 1;
          }
        }
      } catch (orderErr) {
        console.error(
          `[SLIDESOL Reconcile Error] order=${order.orderNumber} ref=${ref}`,
          orderErr
        );
      }
    }

    const expireResult = await Order.updateMany(
      {
        "payment.status": "Pending",
        createdAt: { $lt: maxAgeCutoff },
      },
      {
        $set: { "payment.status": "Failed" },
      }
    );

    const expired = expireResult.modifiedCount ?? 0;

    return jsonResponse({ checked, finalized, expired });
  } catch (error) {
    console.error("[SLIDESOL Reconcile Cron Error]:", error);
    return jsonResponse(
      { error: "Failed to reconcile pending payments." },
      500
    );
  }
}

export async function GET(request: NextRequest) {
  return handleReconcile(request);
}

export async function POST(request: NextRequest) {
  return handleReconcile(request);
}
