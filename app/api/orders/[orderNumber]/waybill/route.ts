import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Order from "@/models/Order";
import { requireAdminSession } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/audit";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { createSpeedafWaybill } from "@/lib/couriers/speedaf";
import { createDhlWaybill } from "@/lib/couriers/dhl";

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

interface FraudCheckSnapshot {
  score?: number;
  level?: "low" | "medium" | "review";
  reasons?: string[];
  clearedBy?: string;
  clearedAt?: Date | string;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(
    `admin:orders:waybill:${admin.userId}`,
    {
      limit: 30,
      windowMs: 15 * 60_000,
    }
  );
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many waybill requests. Please wait a moment."
    );
  }

  try {
    const { orderNumber } = await context.params;
    await connectDB();

    const order = await Order.findOne({
      orderNumber: orderNumber.trim().toUpperCase(),
    });
    if (!order) {
      return NextResponse.json(
        { error: "Order not found." },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const courierValue = String(order.courier || "");
    if (
      order.deliveryMethod === "pickup" ||
      courierValue === "In-Store Pickup"
    ) {
      return NextResponse.json(
        {
          error:
            "Waybills cannot be generated for In-Store Pickup orders.",
        },
        { status: 409, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    if (order.payment.status !== "Paid") {
      return NextResponse.json(
        {
          error:
            "Confirm payment before generating a courier waybill.",
        },
        { status: 409, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    if (order.oversoldRefundRequired) {
      return NextResponse.json(
        {
          error:
            "This order is flagged as oversold and requires a manual refund before dispatch.",
        },
        { status: 409, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const fraudCheck = (
      order as typeof order & { fraudCheck?: FraudCheckSnapshot }
    ).fraudCheck;
    if (fraudCheck?.level === "review" && !fraudCheck?.clearedAt) {
      return NextResponse.json(
        {
          error:
            "Clear the fraud review hold before generating a courier waybill.",
        },
        { status: 409, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const waybillInput = {
      orderNumber: order.orderNumber,
      customer: {
        fullName: order.customer.fullName,
        email: order.customer.email,
        phone: order.customer.phone,
      },
      shippingAddress: {
        country: order.shippingAddress.country,
        region: order.shippingAddress.region,
        city: order.shippingAddress.city,
        landmarkOrGps: order.shippingAddress.landmarkOrGps,
        streetAddress: order.shippingAddress.streetAddress,
        postalCode: order.shippingAddress.postalCode,
      },
      items: order.items.map((item) => ({
        productCode: item.productCode,
        name: item.name,
        color: item.color,
        size: item.size,
        quantity: item.quantity,
        unitPriceGHS: item.unitPriceGHS,
      })),
      pricing: {
        totalGHS: order.pricing.totalGHS,
      },
    };

    const result =
      order.courier === "DHL"
        ? await createDhlWaybill(waybillInput)
        : await createSpeedafWaybill(waybillInput);

    if (!result.ok) {
      if (result.notConfigured) {
        return NextResponse.json(
          {
            ok: false,
            notConfigured: true,
            error:
              "Configure Speedaf/DHL API keys in environment variables to generate live waybills, or enter a tracking number manually.",
          },
          { status: 503, headers: NO_STORE_PRIVATE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          ok: false,
          error: result.error || "Unable to generate courier waybill.",
        },
        { status: 502, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    order.trackingNumber = result.trackingNumber;
    await order.save();

    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "order.waybill.generate",
      resourceType: "Order",
      resourceId: order.orderNumber,
      summary: `Generated ${result.courier} waybill ${result.trackingNumber}`,
      ip,
    });

    return NextResponse.json(
      {
        ok: true,
        trackingNumber: result.trackingNumber,
        labelUrl: result.labelUrl,
        order,
      },
      { status: 200, headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Generate waybill error:", error);
    return NextResponse.json(
      { error: "Failed to generate courier waybill." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}
