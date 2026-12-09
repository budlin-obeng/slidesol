import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

const NEWSLETTER_CONSENT_VERSION = "2026-04-act843";
const schema = z.object({ email: z.string().trim().email().max(254) });

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`newsletter:ip:${ip}`, {
    limit: 10,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many subscription attempts. Please try again shortly."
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

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const now = new Date();
    await connectDB();
    await NewsletterSubscriber.findOneAndUpdate(
      { email },
      {
        $set: {
          status: "subscribed",
          consentVersion: NEWSLETTER_CONSENT_VERSION,
          consentedAt: now,
        },
        $unset: { unsubscribedAt: "" },
        $setOnInsert: { email, subscribedAt: now },
      },
      { upsert: true }
    );

    return NextResponse.json({
      subscribed: true,
      email,
      consentVersion: NEWSLETTER_CONSENT_VERSION,
    });
  } catch (error) {
    console.error("Newsletter subscription error:", error);
    return NextResponse.json(
      {
        error:
          "Unable to complete your subscription right now. Please try again shortly.",
      },
      { status: 503 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkRateLimit(`newsletter:unsub:ip:${ip}`, {
    limit: 10,
    windowMs: 15 * 60_000,
  });
  if (!limit.allowed) {
    return rateLimitResponse(
      limit.retryAfterSeconds,
      "Too many unsubscribe attempts. Please try again shortly."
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

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    await connectDB();
    await NewsletterSubscriber.findOneAndUpdate(
      { email },
      {
        $set: {
          status: "unsubscribed",
          unsubscribedAt: new Date(),
        },
      }
    );

    return NextResponse.json({ unsubscribed: true, email });
  } catch (error) {
    console.error("Newsletter unsubscribe error:", error);
    return NextResponse.json(
      {
        error:
          "Unable to process your unsubscribe request right now. Please try again shortly.",
      },
      { status: 503 }
    );
  }
}
