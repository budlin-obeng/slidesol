import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import PasswordResetToken from "@/models/PasswordResetToken";
import { hashPassword } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";

const RESET_PASSWORD_LIMIT = {
  limit: 10,
  windowMs: 15 * 60 * 1000,
};

const schema = z.object({
  token: z.string().trim().min(32).max(128),
  password: z.string().min(8).max(72),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const status = peekRateLimit(`reset-password:${ip}`, RESET_PASSWORD_LIMIT);
  if (!status.allowed) {
    return rateLimitResponse(
      status.retryAfterSeconds,
      "Too many reset attempts. Please try again later."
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
        { error: "Provide a valid reset token and a new password (8–72 characters)." },
        { status: 400 }
      );
    }

    const limit = checkRateLimit(`reset-password:${ip}`, RESET_PASSWORD_LIMIT);
    if (!limit.allowed) {
      return rateLimitResponse(
        limit.retryAfterSeconds,
        "Too many reset attempts. Please try again later."
      );
    }

    await connectDB();
    const tokenHash = crypto
      .createHash("sha256")
      .update(parsed.data.token)
      .digest("hex");

    const record = await PasswordResetToken.findOneAndUpdate(
      {
        tokenHash,
        used: false,
        expiresAt: { $gt: new Date() },
      },
      { $set: { used: true } },
      { new: true }
    );

    if (!record) {
      return NextResponse.json(
        { error: "This password reset link is invalid or has expired." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await User.updateOne(
      { _id: record.userId },
      { $set: { passwordHash }, $inc: { tokenVersion: 1 } }
    );

    return NextResponse.json({
      ok: true,
      message: "Your password has been updated. You can now sign in to My SLIDESOL.",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reset password right now. Please try again." },
      { status: 500 }
    );
  }
}
