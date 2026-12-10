import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Order, {
  ITrackingEntry,
  TRACKING_STAGES,
  TrackingStage,
} from "@/models/Order";
import { getSession, requireAdminSession, SessionPayload } from "@/lib/auth";
import { dispatchOrderStageNotifications } from "@/lib/notifications";
import { finalizePaidOrder } from "@/lib/inventory";
import { recordAdminAudit } from "@/lib/audit";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

function isClerkSession(session: SessionPayload): boolean {
  return (session as SessionPayload & { provider?: string }).provider === "clerk";
}

const DISPATCH_STAGES: ReadonlySet<TrackingStage> = new Set([
  "Shipped",
  "In Transit",
  "Out for Delivery",
  "Delivered",
]);

const patchOrderSchema = z.object({
  trackingNumber: z.string().trim().max(100).optional(),
  courier: z.enum(["Speedaf", "DHL", "In-Store Pickup"]).optional(),
  deliveryMethod: z.enum(["delivery", "pickup"]).optional(),
  pickupStore: z.string().trim().max(140).optional(),
  estimatedDelivery: z.string().trim().min(1).max(100).optional(),
  shippingAddress: z
    .object({
      city: z.string().trim().min(1).max(100).optional(),
      region: z.string().trim().max(80).optional(),
      landmarkOrGps: z.string().trim().max(200).optional(),
      streetAddress: z.string().trim().max(200).optional(),
      postalCode: z.string().trim().max(30).optional(),
    })
    .optional(),
  paymentStatus: z.enum(["Pending", "Paid", "Failed"]).optional(),
  markPaid: z.boolean().optional(),
  clearFraudHold: z.boolean().optional(),
  channel: z.string().trim().max(40).optional(),
  stage: z.enum(TRACKING_STAGES).optional(),
  note: z.string().trim().max(300).optional(),
});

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

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in to view your order details." },
      { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  try {
    const { orderNumber } = await context.params;
    await connectDB();
    const order = await Order.findOne({
      orderNumber: orderNumber.trim().toUpperCase(),
    }).lean();
    if (!order) {
      return NextResponse.json(
        { error: "Order not found." },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const admin = await requireAdminSession();

    if (!admin) {
      const ownsByUserId = Boolean(
        order.userId && String(order.userId) === session.userId
      );
      const ownsByVerifiedEmail =
        isClerkSession(session) &&
        Boolean(session.email) &&
        order.customer.email.toLowerCase() === session.email.toLowerCase();

      if (!ownsByUserId && !ownsByVerifiedEmail) {
        return NextResponse.json(
          { error: "You do not have permission to view this order." },
          { status: 403, headers: NO_STORE_PRIVATE_HEADERS }
        );
      }

      const {
        notifications: _internalNotifications,
        fraudCheck: _internalFraudCheck,
        ...customerOrder
      } = order;
      void _internalNotifications;
      void _internalFraudCheck;
      return NextResponse.json(
        { order: customerOrder },
        { headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    return NextResponse.json({ order }, { headers: NO_STORE_PRIVATE_HEADERS });
  } catch (error) {
    console.error("Load order detail error:", error);
    return NextResponse.json(
      { error: "Unable to load order details." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`admin:orders:patch:${admin.userId}`, {
    limit: 60,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many order updates. Please wait a moment."
    );
  }

  try {
    const { orderNumber } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = patchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid order update fields." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    await connectDB();

    let order = await Order.findOne({
      orderNumber: orderNumber.trim().toUpperCase(),
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    let metadataChanged = false;
    if (typeof data.trackingNumber === "string") {
      order.trackingNumber = data.trackingNumber;
      metadataChanged = true;
    }
    if (data.courier === "In-Store Pickup") {
      order.deliveryMethod = "pickup";
      order.courier = "Speedaf";
      if (!order.pickupStore) {
        order.pickupStore = order.shippingAddress.city || "Osu Flagship, Accra";
      }
      metadataChanged = true;
    } else if (data.courier) {
      order.courier = data.courier;
      metadataChanged = true;
    }
    if (data.deliveryMethod) {
      order.deliveryMethod = data.deliveryMethod;
      metadataChanged = true;
    }
    if (typeof data.pickupStore === "string") {
      order.pickupStore = data.pickupStore;
      metadataChanged = true;
    }
    if (typeof data.estimatedDelivery === "string") {
      order.estimatedDelivery = data.estimatedDelivery;
      metadataChanged = true;
    }
    if (data.shippingAddress) {
      if (typeof data.shippingAddress.city === "string") {
        order.shippingAddress.city = data.shippingAddress.city;
        metadataChanged = true;
      }
      if (typeof data.shippingAddress.region === "string") {
        order.shippingAddress.region = data.shippingAddress.region;
        metadataChanged = true;
      }
      if (typeof data.shippingAddress.landmarkOrGps === "string") {
        order.shippingAddress.landmarkOrGps = data.shippingAddress.landmarkOrGps;
        metadataChanged = true;
      }
      if (typeof data.shippingAddress.streetAddress === "string") {
        order.shippingAddress.streetAddress = data.shippingAddress.streetAddress;
        metadataChanged = true;
      }
      if (typeof data.shippingAddress.postalCode === "string") {
        order.shippingAddress.postalCode = data.shippingAddress.postalCode;
        metadataChanged = true;
      }
    }

    if (
      (data.paymentStatus === "Pending" || data.paymentStatus === "Failed") &&
      order.payment.status !== data.paymentStatus
    ) {
      if (order.payment.status === "Paid" && order.inventoryDecremented) {
        return NextResponse.json(
          {
            error:
              "Cannot downgrade a paid order whose inventory was already decremented.",
          },
          { status: 409 }
        );
      }
      order.payment.status = data.paymentStatus;
      metadataChanged = true;
    }

    let fraudHoldCleared = false;
    if (data.clearFraudHold === true) {
      if (order.fraudCheck && !order.fraudCheck.clearedAt) {
        order.fraudCheck.clearedBy = admin.email;
        order.fraudCheck.clearedAt = new Date();
        metadataChanged = true;
        fraudHoldCleared = true;
      } else if (!order.fraudCheck) {
        order.fraudCheck = {
          score: 0,
          level: "low",
          reasons: [],
          clearedBy: admin.email,
          clearedAt: new Date(),
        };
        metadataChanged = true;
        fraudHoldCleared = true;
      }
    }

    // Persist courier/tracking/ETA/address/fraud-clear edits before running Paid finalization
    if (metadataChanged) {
      await order.save();
    }

    // Optional manual payment confirmation by admin (supports markPaid or paymentStatus="Paid")
    let justFinalizedPaid = false;
    let isOversold = Boolean(order.oversoldRefundRequired);
    const wantsPaid = data.markPaid === true || data.paymentStatus === "Paid";
    if (wantsPaid && order.payment.status !== "Paid" && !order.oversoldRefundRequired) {
      const finalized = await finalizePaidOrder({
        paystackReference: order.payment.paystackReference,
        channel: data.channel || "admin_confirmed",
      });
      const reloaded = await Order.findOne({ orderNumber: order.orderNumber });
      if (!reloaded) {
        return NextResponse.json(
          { error: "Order not found." },
          { status: 404 }
        );
      }
      order = reloaded;
      isOversold = Boolean(finalized.oversold || order.oversoldRefundRequired);
      if (!finalized.alreadyProcessed && !finalized.oversold) {
        justFinalizedPaid = true;
      } else if (
        finalized.alreadyProcessed &&
        !finalized.oversold &&
        !order.oversoldRefundRequired &&
        order.payment.status !== "Paid"
      ) {
        order.payment.status = "Paid";
        if (!order.payment.paidAt) {
          order.payment.paidAt = new Date();
        }
        await order.save();
      }
    }

    // Advance tracking stage through the 10-stage timeline with notification deduplication
    let notificationDispatched = false;
    if (data.stage) {
      const targetStage: TrackingStage = data.stage;
      const targetIndex = TRACKING_STAGES.indexOf(targetStage);
      const isPostPaymentStage = targetStage !== "Order Confirmed";

      if (isPostPaymentStage && order.oversoldRefundRequired) {
        return NextResponse.json(
          {
            error:
              "This order is flagged as oversold and requires a manual refund before advancing fulfillment stages.",
            oversold: true,
          },
          { status: 409 }
        );
      }

      if (isPostPaymentStage && order.payment.status !== "Paid") {
        return NextResponse.json(
          { error: "Confirm payment before advancing fulfillment stages." },
          { status: 409 }
        );
      }

      if (
        DISPATCH_STAGES.has(targetStage) &&
        order.fraudCheck?.level === "review" &&
        !order.fraudCheck?.clearedAt
      ) {
        return NextResponse.json(
          {
            error:
              "Clear the fraud review hold before dispatching this order.",
          },
          { status: 409 }
        );
      }

      const isAlreadyDelivered = order.trackingTimeline.some(
        (entry) => entry.stage === "Delivered" && entry.completed
      );
      if (targetStage === "Delivery Exception" && isAlreadyDelivered) {
        return NextResponse.json(
          {
            error:
              "Cannot flag a delivery exception on an already delivered order.",
          },
          { status: 409 }
        );
      }

      const trimmedNote = (data.note || "").trim();
      const existingEntry = order.trackingTimeline.find(
        (entry) => entry.stage === targetStage
      );
      const wasAlreadyCompleted = Boolean(existingEntry?.completed);
      const previousNote = (existingEntry?.note || "").trim();
      const stageNewlyCompleted = !wasAlreadyCompleted;
      const noteChanged = Boolean(trimmedNote && trimmedNote !== previousNote);
      const clearsActiveException =
        (targetStage === "Out for Delivery" || targetStage === "Delivered") &&
        Boolean(
          order.trackingTimeline.find((e) => e.stage === "Delivery Exception")
            ?.completed
        );

      if (stageNewlyCompleted || noteChanged || clearsActiveException) {
        const now = new Date();

        order.trackingTimeline = order.trackingTimeline.map((entry) => {
          const plain = toPlainTrackingEntry(entry);
          const idx = TRACKING_STAGES.indexOf(plain.stage);

          if (targetStage === "Delivery Exception") {
            if (plain.stage === "Delivery Exception") {
              return {
                ...plain,
                completed: true,
                timestamp: stageNewlyCompleted ? now : plain.timestamp,
                note:
                  trimmedNote ||
                  plain.note ||
                  "Delivery exception logged — courier attempting follow-up.",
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
              timestamp: stageNewlyCompleted ? now : plain.timestamp,
              note: trimmedNote || plain.note || `${targetStage} confirmed.`,
            };
          }

          if (idx < targetIndex && stageNewlyCompleted && !plain.completed) {
            return {
              ...plain,
              completed: true,
              timestamp: now,
              note: plain.note || `${plain.stage} confirmed.`,
            };
          }

          return plain;
        });

        // Persist timeline changes before dispatching notifications
        await order.save();

        const duplicateOfJustFinalized =
          justFinalizedPaid && targetStage === "Payment Confirmed";

        // Only dispatch customer notifications when a stage is newly completed (never on note-only edits)
        if (stageNewlyCompleted && !duplicateOfJustFinalized) {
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
          notificationDispatched = true;
        }
      }
    }

    const auditParts: string[] = [];
    if (data.markPaid) auditParts.push(`markPaid(${data.channel || "manual"})`);
    if (fraudHoldCleared) auditParts.push("clearFraudHold");
    if (data.stage) auditParts.push(`stage=${data.stage}`);
    if (data.trackingNumber !== undefined) auditParts.push(`tracking=${data.trackingNumber || "cleared"}`);
    if (data.courier) auditParts.push(`courier=${data.courier}`);
    if (data.note) auditParts.push(`note=${data.note.slice(0, 80)}`);

    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "order.update",
      resourceType: "Order",
      resourceId: order.orderNumber,
      summary: auditParts.join("; ") || "Updated order metadata",
      ip,
    });

    return NextResponse.json({
      order,
      notificationDispatched,
      oversold: isOversold,
    });
  } catch (error) {
    console.error("Update order error:", error);
    return NextResponse.json(
      { error: "Failed to update order." },
      { status: 400 }
    );
  }
}
