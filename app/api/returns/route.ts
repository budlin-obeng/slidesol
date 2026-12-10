import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import ReturnRequest from "@/models/ReturnRequest";
import Order from "@/models/Order";
import { getSession, requireAdminSession, SessionPayload } from "@/lib/auth";
import { recordAdminAudit } from "@/lib/audit";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

function isClerkSession(session: SessionPayload): boolean {
  return (session as SessionPayload & { provider?: string }).provider === "clerk";
}

const createReturnSchema = z.object({
  orderNumber: z.string().trim().min(3).max(40),
  type: z.enum(["Return", "Exchange"]).default("Return"),
  reason: z.string().trim().min(5).max(1000),
  requestedSize: z.string().trim().max(16).optional().default(""),
  items: z
    .array(
      z.object({
        productCode: z.string().trim().min(1).max(40),
        color: z.string().trim().min(1).max(60),
        size: z.string().trim().min(1).max(16),
        quantity: z.number().int().min(1).max(20),
        requestedSize: z.string().trim().max(16).optional().default(""),
      })
    )
    .max(25)
    .optional(),
});

const ALLOWED_RETURN_TRANSITIONS: Record<string, Set<string>> = {
  Requested: new Set([
    "Requested",
    "Approved",
    "In Transit",
    "Completed",
    "Rejected",
  ]),
  Approved: new Set(["Approved", "In Transit", "Completed", "Rejected"]),
  "In Transit": new Set(["In Transit", "Completed", "Rejected"]),
  Completed: new Set(["Completed"]),
  Rejected: new Set(["Rejected"]),
};

const patchReturnSchema = z.object({
  id: z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), {
    message: "Invalid return request ID.",
  }),
  status: z.enum([
    "Requested",
    "Approved",
    "In Transit",
    "Completed",
    "Rejected",
  ]),
  adminNote: z.string().trim().max(500).optional(),
});

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    await connectDB();
    const scope = request.nextUrl.searchParams.get("scope");

    if (scope === "admin") {
      const admin = await requireAdminSession();
      if (!admin) {
        return NextResponse.json(
          { error: "Admin access required." },
          { status: 401 }
        );
      }
      const returns = await ReturnRequest.find()
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();
      return NextResponse.json({ returns });
    }

    // Strictly scope customer returns to authenticated userId
    const returns = await ReturnRequest.find({ userId: session.userId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({ returns });
  } catch (error) {
    console.error("Load returns error:", error);
    return NextResponse.json(
      { error: "Failed to load return requests." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in required to submit a return or exchange." },
      { status: 401 }
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = createReturnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Select an order and provide a clear reason (at least 5 characters) for your request.",
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const orderNumber = data.orderNumber.replace(/\s+/g, "").toUpperCase();

    await connectDB();
    // Match orders owned by userId or by verified Clerk email (never unverified local emails)
    const ownerClauses: Record<string, unknown>[] = [{ userId: session.userId }];
    if (isClerkSession(session) && session.email) {
      ownerClauses.push({ "customer.email": session.email.toLowerCase() });
    }
    const order = await Order.findOne({
      orderNumber,
      $or: ownerClauses,
    }).lean();

    if (!order) {
      return NextResponse.json(
        { error: "Order not found under your My SLIDESOL account." },
        { status: 404 }
      );
    }

    if (order.payment.status !== "Paid") {
      return NextResponse.json(
        { error: "Returns and exchanges are only available for paid orders." },
        { status: 400 }
      );
    }

    const existingBlocking = await ReturnRequest.findOne({
      orderNumber: order.orderNumber,
      status: { $in: ["Requested", "Approved", "In Transit", "Completed"] },
    })
      .select("status")
      .lean();
    if (existingBlocking) {
      return NextResponse.json(
        {
          error:
            existingBlocking.status === "Completed"
              ? "A return or exchange has already been completed for this order."
              : "An open return or exchange request already exists for this order.",
        },
        { status: 409 }
      );
    }

    let validatedItems;
    if (data.items && data.items.length > 0) {
      // Aggregate requested quantities per (productCode, color, size) and verify against order.items
      const requestedMap = new Map<
        string,
        {
          productCode: string;
          name: string;
          color: string;
          size: string;
          quantity: number;
          requestedSize: string;
        }
      >();

      for (const reqItem of data.items) {
        const matched = order.items.find(
          (oi) =>
            oi.productCode.toUpperCase() === reqItem.productCode.toUpperCase() &&
            oi.color.toLowerCase() === reqItem.color.toLowerCase() &&
            oi.size === reqItem.size
        );
        if (!matched) {
          return NextResponse.json(
            {
              error: `Item ${reqItem.productCode} (${reqItem.color}, EU ${reqItem.size}) was not part of this order.`,
            },
            { status: 400 }
          );
        }

        const key = `${matched.productCode}::${matched.color.toLowerCase()}::${matched.size}`;
        const existing = requestedMap.get(key);
        const nextQty = (existing?.quantity ?? 0) + reqItem.quantity;
        if (nextQty > matched.quantity) {
          return NextResponse.json(
            {
              error: `Requested quantity exceeds purchased quantity for ${matched.name} (EU ${matched.size}).`,
            },
            { status: 400 }
          );
        }

        requestedMap.set(key, {
          productCode: matched.productCode,
          name: matched.name,
          color: matched.color,
          size: matched.size,
          quantity: nextQty,
          requestedSize:
            data.type === "Exchange"
              ? reqItem.requestedSize || data.requestedSize || ""
              : "",
        });
      }

      validatedItems = Array.from(requestedMap.values());
    } else {
      validatedItems = order.items.map((item) => ({
        productCode: item.productCode,
        name: item.name,
        color: item.color,
        size: item.size,
        quantity: item.quantity,
        requestedSize: data.type === "Exchange" ? data.requestedSize || "" : "",
      }));
    }

    const created = await ReturnRequest.create({
      orderNumber: order.orderNumber,
      userId: session.userId,
      customerEmail: session.email.toLowerCase(),
      type: data.type,
      items: validatedItems,
      reason: data.reason,
      status: "Requested",
    });

    return NextResponse.json({ returnRequest: created }, { status: 201 });
  } catch (error) {
    console.error("Create return error:", error);
    return NextResponse.json(
      { error: "Could not submit return request." },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const patchLimit = await checkRateLimitAsync(`admin:returns:${admin.userId}`, {
    limit: 40,
    windowMs: 15 * 60_000,
  });
  if (!patchLimit.allowed) {
    return rateLimitResponse(patchLimit.retryAfterSeconds, "Too many return updates. Please wait.");
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const parsed = patchReturnSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid return request update." },
        { status: 400 }
      );
    }

    await connectDB();
    const existing = await ReturnRequest.findById(parsed.data.id);
    if (!existing) {
      return NextResponse.json(
        { error: "Return request not found." },
        { status: 404 }
      );
    }

    const allowedNext = ALLOWED_RETURN_TRANSITIONS[existing.status];
    if (allowedNext && !allowedNext.has(parsed.data.status)) {
      return NextResponse.json(
        {
          error: `Cannot transition a ${existing.status.toLowerCase()} return request to ${parsed.data.status}.`,
        },
        { status: 409 }
      );
    }

    existing.status = parsed.data.status;
    if (typeof parsed.data.adminNote === "string") {
      existing.adminNote = parsed.data.adminNote;
    }
    await existing.save();

    await recordAdminAudit({
      actorClerkId: admin.userId,
      actorEmail: admin.email,
      action: "return.update",
      resourceType: "ReturnRequest",
      resourceId: existing.orderNumber,
      summary: `status=${existing.status}${parsed.data.adminNote ? `; note=${parsed.data.adminNote.slice(0, 80)}` : ""}`,
      ip,
    });

    return NextResponse.json({ returnRequest: existing });
  } catch (error) {
    console.error("Update return error:", error);
    return NextResponse.json(
      { error: "Unable to update return request." },
      { status: 400 }
    );
  }
}
