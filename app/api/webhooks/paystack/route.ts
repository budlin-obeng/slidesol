import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import { finalizePaidOrder } from "@/lib/inventory";

export async function POST(request: NextRequest) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey || secretKey.includes("replace_with")) {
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

  try {
    const event = JSON.parse(rawBody);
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

      if (
        txStatus !== "success" ||
        txCurrency !== "GHS" ||
        !Number.isFinite(txAmount) ||
        txAmount !== expectedAmountPesewas
      ) {
        console.error(
          `[Paystack Webhook Mismatch] order=${order.orderNumber} status=${txStatus} currency=${txCurrency} amount=${txAmount} expected=${expectedAmountPesewas}`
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
      (event.event === "charge.failed" || event.event === "charge.reversed") &&
      event.data?.reference
    ) {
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
      { status: 400 }
    );
  }
}
