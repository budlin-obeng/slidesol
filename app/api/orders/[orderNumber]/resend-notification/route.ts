import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import Order, { TRACKING_STAGES, TrackingStage } from "@/models/Order";
import { requireAdminSession } from "@/lib/auth";
import { dispatchOrderStageNotifications } from "@/lib/notifications";

const resendSchema = z.object({
  channel: z.enum(["email", "sms", "both"]).optional().default("both"),
});

export async function POST(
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

  try {
    const { orderNumber } = await context.params;
    let rawBody: unknown = {};
    const text = await request.text();
    if (text.trim()) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        return NextResponse.json(
          { error: "Invalid request payload." },
          { status: 400 }
        );
      }
    }

    const parsed = resendSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid notification channel. Use email, sms, or both." },
        { status: 400 }
      );
    }

    const { channel } = parsed.data;
    await connectDB();

    const order = await Order.findOne({
      orderNumber: orderNumber.trim().toUpperCase(),
    });
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    // Determine current active stage (prefer active Delivery Exception, otherwise latest completed stage)
    let currentStage: TrackingStage = "Order Confirmed";
    let currentNote = "";

    const activeException = order.trackingTimeline.find(
      (entry) => entry.stage === "Delivery Exception" && entry.completed
    );

    if (activeException) {
      currentStage = "Delivery Exception";
      currentNote = activeException.note || "";
    } else {
      let maxIdx = -1;
      for (const entry of order.trackingTimeline) {
        if (entry.completed && entry.stage !== "Delivery Exception") {
          const idx = TRACKING_STAGES.indexOf(entry.stage);
          if (idx > maxIdx) {
            maxIdx = idx;
            currentStage = entry.stage;
            currentNote = entry.note || "";
          }
        }
      }
    }

    const dispatchedLogs = await dispatchOrderStageNotifications({
      orderNumber: order.orderNumber,
      customerName: order.customer.fullName,
      email: order.customer.email,
      phone: order.customer.phone,
      country: order.shippingAddress?.country,
      stage: currentStage,
      courier: order.courier,
      deliveryMethod: order.deliveryMethod,
      pickupStore: order.pickupStore,
      trackingNumber: order.trackingNumber,
      note: currentNote,
    });

    const filteredLogs =
      channel === "both"
        ? dispatchedLogs
        : dispatchedLogs.filter((entry) => entry.channel === channel);

    if (filteredLogs.length > 0) {
      order.notifications.push(...filteredLogs);
      await order.save();
    }

    const channelLabel =
      channel === "both"
        ? "email and SMS"
        : channel === "email"
          ? "email"
          : "SMS";

    return NextResponse.json(
      {
        ok: true,
        message: `Re-dispatched ${currentStage} notification (${channelLabel}) for order ${order.orderNumber}.`,
      },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  } catch (error) {
    console.error("Resend notification error:", error);
    return NextResponse.json(
      { error: "Failed to resend order notification." },
      { status: 500 }
    );
  }
}
