import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import Order, {
  ITrackingEntry,
  TRACKING_STAGES,
  TrackingStage,
} from "@/models/Order";
import {
  dispatchOrderStageNotifications,
  isPlaceholderValue,
} from "@/lib/notifications";

const SPEEDAF_EVENT_MAP: Record<string, TrackingStage> = {
  picked_up: "Shipped",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  exception: "Delivery Exception",
};

function timingSafeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeNote(raw: unknown, fallback: string): string {
  const cleaned = String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  return cleaned || fallback;
}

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

/**
 * Speedaf Ghana webhook handler.
 * Fails closed (503) if SPEEDAF_WEBHOOK_SECRET is not configured.
 */
export async function POST(request: NextRequest) {
  const configuredSecret = (process.env.SPEEDAF_WEBHOOK_SECRET || "").trim();
  if (!configuredSecret || isPlaceholderValue(configuredSecret)) {
    return NextResponse.json(
      { error: "Speedaf webhook is not configured." },
      { status: 503 }
    );
  }

  const headerSecret = request.headers.get("x-speedaf-webhook-secret") || "";
  if (!headerSecret || !timingSafeMatch(headerSecret, configuredSecret)) {
    return NextResponse.json(
      { error: "Invalid Speedaf webhook secret." },
      { status: 401 }
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  try {
    const trackingNumber = String(
      payload.billCode || payload.trackingNumber || ""
    ).trim();
    const statusCode = String(payload.action || payload.status || "")
      .trim()
      .toLowerCase();
    const note = sanitizeNote(
      payload.msg || payload.note,
      "Updated via Speedaf Ghana."
    );

    if (!trackingNumber) {
      return NextResponse.json(
        { error: "trackingNumber / billCode is required." },
        { status: 400 }
      );
    }

    const mappedStage = SPEEDAF_EVENT_MAP[statusCode];
    if (!mappedStage) {
      return NextResponse.json({
        received: true,
        ignored: true,
      });
    }

    await connectDB();
    const order = await Order.findOne({ trackingNumber, courier: "Speedaf" });
    if (!order) {
      return NextResponse.json(
        { error: "Matching Speedaf order not found." },
        { status: 404 }
      );
    }

    if (order.oversoldRefundRequired) {
      return NextResponse.json(
        {
          error:
            "Cannot update tracking for an oversold order pending refund review.",
        },
        { status: 409 }
      );
    }

    if (order.payment.status !== "Paid") {
      return NextResponse.json(
        { error: "Cannot update tracking for an unpaid order." },
        { status: 409 }
      );
    }

    const isAlreadyDelivered = order.trackingTimeline.some(
      (entry) => entry.stage === "Delivered" && entry.completed
    );
    if (mappedStage === "Delivery Exception" && isAlreadyDelivered) {
      return NextResponse.json(
        {
          error:
            "Cannot flag a delivery exception on an already delivered order.",
        },
        { status: 409 }
      );
    }

    const targetIndex = TRACKING_STAGES.indexOf(mappedStage);
    let currentMaxIndex = -1;
    let hasActiveException = false;
    for (const entry of order.trackingTimeline) {
      if (entry.stage === "Delivery Exception") {
        hasActiveException = Boolean(entry.completed);
        continue;
      }
      if (entry.completed) {
        const idx = TRACKING_STAGES.indexOf(entry.stage);
        if (idx > currentMaxIndex) currentMaxIndex = idx;
      }
    }

    const clearsActiveException =
      hasActiveException &&
      (mappedStage === "Out for Delivery" || mappedStage === "Delivered");

    if (
      mappedStage !== "Delivery Exception" &&
      targetIndex <= currentMaxIndex &&
      !clearsActiveException
    ) {
      return NextResponse.json({
        updated: false,
        ignored: true,
        orderNumber: order.orderNumber,
        stage: mappedStage,
      });
    }

    const now = new Date();
    let shouldNotify = true;

    if (mappedStage === "Delivery Exception") {
      const existingException = order.trackingTimeline.find(
        (entry) => entry.stage === "Delivery Exception" && entry.completed
      );
      if (existingException) {
        const sameNote =
          (existingException.note || "").trim().toLowerCase() ===
          note.trim().toLowerCase();
        const elapsedMs =
          now.getTime() - new Date(existingException.timestamp).getTime();
        const withinCooldown = Number.isFinite(elapsedMs) && elapsedMs < 30 * 60_000;

        if (sameNote) {
          return NextResponse.json({
            updated: false,
            ignored: true,
            orderNumber: order.orderNumber,
            stage: mappedStage,
          });
        }
        if (withinCooldown) {
          shouldNotify = false;
        }
      }
    }

    order.trackingTimeline = order.trackingTimeline.map((entry) => {
      const plain = toPlainTrackingEntry(entry);
      const idx = TRACKING_STAGES.indexOf(plain.stage);

      if (mappedStage === "Delivery Exception") {
        return plain.stage === "Delivery Exception"
          ? { ...plain, completed: true, timestamp: now, note }
          : plain;
      }

      if (plain.stage === "Delivery Exception") {
        if (
          mappedStage === "Out for Delivery" ||
          mappedStage === "Delivered"
        ) {
          return {
            ...plain,
            completed: false,
          };
        }
        return plain;
      }

      if (idx === targetIndex) {
        return {
          ...plain,
          completed: true,
          timestamp: now,
          note,
        };
      }

      if (idx < targetIndex && !plain.completed) {
        return {
          ...plain,
          completed: true,
          timestamp: now,
          note: plain.note || `${plain.stage} confirmed.`,
        };
      }

      return plain;
    });

    await order.save();

    if (shouldNotify) {
      const logs = await dispatchOrderStageNotifications({
        orderNumber: order.orderNumber,
        customerName: order.customer.fullName,
        email: order.customer.email,
        phone: order.customer.phone,
        country: order.shippingAddress?.country,
        stage: mappedStage,
        courier: "Speedaf",
        deliveryMethod: order.deliveryMethod,
        pickupStore: order.pickupStore,
        trackingNumber,
        note,
      });
      if (logs.length > 0) {
        order.notifications.push(...logs);
        await order.save();
      }
    }

    return NextResponse.json({
      updated: true,
      orderNumber: order.orderNumber,
      stage: mappedStage,
    });
  } catch (error) {
    console.error("Speedaf webhook error:", error);
    return NextResponse.json(
      { error: "Speedaf webhook processing failed." },
      { status: 500 }
    );
  }
}
