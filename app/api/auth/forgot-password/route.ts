import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { SITE_CONFIG } from "@/lib/site-config";

const FORGOT_PASSWORD_LIMIT = {
  limit: 5,
  windowMs: 15 * 60 * 1000,
};

const schema = z.object({
  email: z.string().trim().email().max(254),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const status = peekRateLimit(`forgot-password:${ip}`, FORGOT_PASSWORD_LIMIT);
  if (!status.allowed) {
    return rateLimitResponse(
      status.retryAfterSeconds,
      "Too many password reset requests. Please try again in 15 minutes."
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

    const limit = checkRateLimit(
      `forgot-password:${ip}`,
      FORGOT_PASSWORD_LIMIT
    );
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many password reset requests. Please try again in 15 minutes."
      );
    }

    const email = parsed.data.email.toLowerCase();
    await connectDB();

    const user = await User.findOne({ email }).select("_id fullName email").lean();
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes

      await PasswordResetToken.deleteMany({ userId: user._id, used: false });
      await PasswordResetToken.create({
        userId: user._id,
        tokenHash,
        expiresAt,
        used: false,
      });

      const resetUrl = `${SITE_CONFIG.url}/reset-password?token=${rawToken}`;

      if (process.env.RESEND_API_KEY) {
        try {
          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: process.env.EMAIL_FROM || "SLIDESOL <concierge@slidesol.com>",
              to: [user.email],
              subject: "Reset your My SLIDESOL password",
              text: `Hello ${user.fullName},\n\nUse the link below within 30 minutes to set a new My SLIDESOL password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this message.`,
            }),
            signal: AbortSignal.timeout(10_000),
          });
        } catch {
          console.error("[SLIDESOL Password Reset] Resend dispatch failed.");
        }
      } else if (process.env.NODE_ENV !== "production") {
        console.info(`[SLIDESOL Dev Password Reset] url=${resetUrl}`);
      }
    }

    // Always return uniform message to prevent account enumeration
    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email address, a password reset link has been sent.",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process password reset right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
