import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import Order, { ITrackingEntry } from "@/models/Order";
import { finalizePaidOrder } from "@/lib/inventory";
import { isPlaceholderValue } from "@/lib/notifications";

function toPlainTrackingEntry(entry: ITrackingEntry): ITrackingEntry {
  const maybeSubdoc = entry as ITrackingEntry & {
    toObject?: () => ITrackingEntry;
  };
  return typeof maybeSubdoc.toObject === "function"
    ? maybeSubdoc.toObject()
    : {
        stage: entry.stage,
        note: entry.note,
        timestamp: entry.timestamp,
        completed: entry.completed,
      };
}

export async function POST(request: NextRequest) {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY || "").trim();
  if (!secretKey || isPlaceholderValue(secretKey)) {
    return NextResponse.json(
      { error: "Paystack webhook is not configured." },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature") || "";

  const expectedHash = crypto
    .createHmac("sha512", secretKey)
    .update(rawBody)
    .digest("hex");

  const sigBuffer = Buffer.from(signature, "utf8");
  const expBuffer = Buffer.from(expectedHash, "utf8");

  if (
    sigBuffer.length !== expBuffer.length ||
    !crypto.timingSafeEqual(sigBuffer, expBuffer)
  ) {
    return NextResponse.json(
      { error: "Invalid HMAC SHA-512 signature." },
      { status: 401 }
    );
  }

  let event: {
    event?: string;
    data?: {
      reference?: unknown;
      status?: unknown;
      currency?: unknown;
      amount?: unknown;
      channel?: unknown;
      domain?: unknown;
      metadata?: { orderNumber?: unknown };
      transaction?: { reference?: unknown };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  try {
    await connectDB();

    if (event.event === "charge.success" && event.data?.reference) {
      const reference = String(event.data.reference).trim();
      const order = await Order.findOne({
        "payment.paystackReference": reference,
      });

      if (!order) {
        return NextResponse.json({ received: true, ignored: true });
      }

      const txStatus = String(event.data.status || "").toLowerCase();
      const txCurrency = String(event.data.currency || "").toUpperCase();
      const txAmount = Number(event.data.amount);
      const expectedAmountPesewas = Math.round(order.pricing.totalGHS * 100);
      const txDomain =
        event.data.domain !== undefined && event.data.domain !== null
          ? String(event.data.domain).trim().toLowerCase()
          : "";
      const metaOrderNumber =
        event.data.metadata?.orderNumber !== undefined &&
        event.data.metadata?.orderNumber !== null
          ? String(event.data.metadata.orderNumber).trim().toUpperCase()
          : "";

      const requireLiveDomain =
        secretKey.startsWith("sk_live_") ||
        process.env.STRICT_PRODUCTION_KEYS === "true";
      const domainMismatch =
        requireLiveDomain && Boolean(txDomain) && txDomain !== "live";
      const metadataMismatch =
        Boolean(metaOrderNumber) &&
        metaOrderNumber !== order.orderNumber.toUpperCase();

      if (
        txStatus !== "success" ||
        txCurrency !== "GHS" ||
        !Number.isFinite(txAmount) ||
        txAmount !== expectedAmountPesewas ||
        domainMismatch ||
        metadataMismatch
      ) {
        console.error(
          `[Paystack Webhook Mismatch] order=${order.orderNumber} status=${txStatus} currency=${txCurrency} amount=${txAmount} expected=${expectedAmountPesewas} domain=${txDomain || "n/a"} metaOrder=${metaOrderNumber || "n/a"}`
        );
        return NextResponse.json(
          { error: "Transaction verification mismatch." },
          { status: 400 }
        );
      }

      await finalizePaidOrder({
        paystackReference: reference,
        channel: String(event.data.channel || "paystack"),
      });
    } else if (
      event.event === "charge.reversed" ||
      event.event === "charge.dispute.create"
    ) {
      const rawRef =
        event.data?.reference ?? event.data?.transaction?.reference ?? "";
      const reference = String(rawRef).trim();

      if (reference) {
        const order = await Order.findOne({
          "payment.paystackReference": reference,
        });

        if (order) {
          if (order.payment.status === "Paid") {
            const targetPaymentStatus =
              event.event === "charge.dispute.create" ? "Disputed" : "Reversed";
            const holdNote = "Payment reversed/disputed — hold shipment";
            const now = new Date();

            order.payment.status = targetPaymentStatus;

            let updatedException = false;
            order.trackingTimeline = order.trackingTimeline.map((entry) => {
              const plain = toPlainTrackingEntry(entry);
              if (plain.stage === "Delivery Exception") {
                updatedException = true;
                return {
                  ...plain,
                  completed: true,
                  timestamp: now,
                  note: holdNote,
                };
              }
              return plain;
            });

            if (!updatedException) {
              order.trackingTimeline.push({
                stage: "Delivery Exception",
                note: holdNote,
                timestamp: now,
                completed: true,
              });
            }

            await order.save();

            console.error(
              `[SLIDESOL PAYMENT REVERSAL ALERT] event=${event.event} order=${order.orderNumber} reference=${reference} status=${targetPaymentStatus} totalGHS=${order.pricing.totalGHS}`
            );
          } else if (
            event.event === "charge.reversed" &&
            order.payment.status === "Pending"
          ) {
            order.payment.status = "Failed";
            await order.save();
          }
        }
      }
    } else if (event.event === "charge.failed" && event.data?.reference) {
      await Order.updateOne(
        {
          "payment.paystackReference": String(event.data.reference).trim(),
          "payment.status": "Pending",
        },
        { $set: { "payment.status": "Failed" } }
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Paystack webhook processing error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
