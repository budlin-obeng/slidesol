import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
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
import { fetchSpeedafTracking } from "@/lib/couriers/speedaf";
import { fetchDhlTracking } from "@/lib/couriers/dhl";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const MAX_ORDERS_PER_RUN = 30;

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

function isForwardStage(
  timeline: ITrackingEntry[],
  targetStage: TrackingStage
): boolean {
  const isAlreadyDelivered = timeline.some(
    (entry) => entry.stage === "Delivered" && entry.completed
  );
  if (isAlreadyDelivered) return false;

  if (targetStage === "Delivery Exception") {
    const alreadyFlagged = timeline.some(
      (entry) => entry.stage === "Delivery Exception" && entry.completed
    );
    return !alreadyFlagged;
  }

  const targetIndex = TRACKING_STAGES.indexOf(targetStage);
  if (targetIndex < 0) return false;

  let highestCompletedNormalIdx = -1;
  for (const entry of timeline) {
    if (entry.stage === "Delivery Exception" || !entry.completed) continue;
    const idx = TRACKING_STAGES.indexOf(entry.stage);
    if (idx > highestCompletedNormalIdx) {
      highestCompletedNormalIdx = idx;
    }
  }

  return targetIndex > highestCompletedNormalIdx;
}

async function handleSyncTracking(request: NextRequest) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret || isPlaceholderValue(cronSecret)) {
    return jsonResponse(
      { error: "Cron tracking sync secret is not configured." },
      503
    );
  }

  if (
    !isAuthorizedCronRequest(request.headers.get("authorization"), cronSecret)
  ) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  try {
    await connectDB();

    const activeOrders = await Order.find({
      "payment.status": "Paid",
      courier: { $in: ["Speedaf", "DHL"] },
      deliveryMethod: { $ne: "pickup" },
      trackingNumber: { $exists: true, $nin: ["", null] },
      trackingTimeline: {
        $not: { $elemMatch: { stage: "Delivered", completed: true } },
      },
    })
      .sort({ updatedAt: 1 })
      .limit(MAX_ORDERS_PER_RUN);

    let checked = 0;
    let updated = 0;
    let skipped = 0;

    for (const order of activeOrders) {
      const trackingNumber = (order.trackingNumber || "").trim();
      if (!trackingNumber) {
        skipped += 1;
        continue;
      }

      checked += 1;

      try {
        const pollResult =
          order.courier === "DHL"
            ? await fetchDhlTracking(trackingNumber)
            : await fetchSpeedafTracking(trackingNumber);

        if (!pollResult.ok || !pollResult.stage) {
          skipped += 1;
          continue;
        }

        const targetStage = pollResult.stage;
        if (!isForwardStage(order.trackingTimeline, targetStage)) {
          skipped += 1;
          continue;
        }

        const now = new Date();
        const targetIndex = TRACKING_STAGES.indexOf(targetStage);
        const trimmedNote = (pollResult.note || "").trim();

        order.trackingTimeline = order.trackingTimeline.map((entry) => {
          const plain = toPlainTrackingEntry(entry);
          const idx = TRACKING_STAGES.indexOf(plain.stage);

          if (targetStage === "Delivery Exception") {
            if (plain.stage === "Delivery Exception") {
              return {
                ...plain,
                completed: true,
                timestamp: now,
                note:
                  trimmedNote ||
                  plain.note ||
                  `${order.courier} reported a delivery exception.`,
              };
            }
            return plain;
          }

          if (plain.stage === "Delivery Exception") {
            if (
              targetStage === "Out for Delivery" ||
              targetStage === "Delivered"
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
              note:
                trimmedNote ||
                plain.note ||
                `${targetStage} confirmed by ${order.courier}.`,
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

        const logs = await dispatchOrderStageNotifications({
          orderNumber: order.orderNumber,
          customerName: order.customer.fullName,
          email: order.customer.email,
          phone: order.customer.phone,
          country: order.shippingAddress?.country,
          stage: targetStage,
          courier: order.courier,
          deliveryMethod: order.deliveryMethod,
          pickupStore: order.pickupStore,
          trackingNumber: order.trackingNumber,
          note: trimmedNote,
        });

        if (logs.length > 0) {
          order.notifications.push(...logs);
          await order.save();
        }

        updated += 1;
      } catch (orderErr) {
        console.error(
          `[SLIDESOL Tracking Sync Error] order=${order.orderNumber} courier=${order.courier}`,
          orderErr
        );
        skipped += 1;
      }
    }

    return jsonResponse({ checked, updated, skipped });
  } catch (error) {
    console.error("[SLIDESOL Sync Tracking Cron Error]:", error);
    return jsonResponse(
      { error: "Failed to sync courier tracking updates." },
      500
    );
  }
}

export async function GET(request: NextRequest) {
  return handleSyncTracking(request);
}

export async function POST(request: NextRequest) {
  return handleSyncTracking(request);
}
