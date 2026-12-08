import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import {
  setSessionCookie,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
  recordRateLimitHit,
} from "@/lib/rate-limit";

const LOGIN_FAIL_LIMIT = {
  limit: 10,
  windowMs: 15 * 60_000,
};

const LOGIN_IP_BURST_LIMIT = {
  limit: 60,
  windowMs: 15 * 60_000,
};

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const ipFailStatus = peekRateLimit(
    `auth:login:fail:ip:${ip}`,
    LOGIN_FAIL_LIMIT
  );
  if (!ipFailStatus.allowed) {
    return rateLimitResponse(
      ipFailStatus.retryAfterSeconds,
      "Too many sign-in attempts. Please wait a few minutes before trying again."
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

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid email and password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const emailFailStatus = peekRateLimit(
      `auth:login:fail:email:${email}`,
      LOGIN_FAIL_LIMIT
    );
    if (!emailFailStatus.allowed) {
      return rateLimitResponse(
        emailFailStatus.retryAfterSeconds,
        "Too many sign-in attempts for this account. Please try again later."
      );
    }

    const ipBurst = checkRateLimit(
      `auth:login:burst:ip:${ip}`,
      LOGIN_IP_BURST_LIMIT
    );
    if (!ipBurst.allowed) {
      return rateLimitResponse(
        ipBurst.retryAfterSeconds,
        "Too many sign-in requests from this network. Please wait a moment and try again."
      );
    }

    await connectDB();
    const user = await User.findOne({ email });
    if (!user) {
      await verifyDummyPassword(parsed.data.password);
      recordRateLimitHit(`auth:login:fail:ip:${ip}`, LOGIN_FAIL_LIMIT);
      recordRateLimitHit(`auth:login:fail:email:${email}`, LOGIN_FAIL_LIMIT);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      recordRateLimitHit(`auth:login:fail:ip:${ip}`, LOGIN_FAIL_LIMIT);
      recordRateLimitHit(`auth:login:fail:email:${email}`, LOGIN_FAIL_LIMIT);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    await setSessionCookie({
      userId: String(user._id),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
    });

    const hasBirthday = Boolean(user.birthday?.month && user.birthday?.day);

    return NextResponse.json({
      user: {
        id: String(user._id),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        ...(hasBirthday ? { birthday: user.birthday } : {}),
        birthdayLocked: Boolean(user.birthdayLocked),
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Sign in is temporarily unavailable. Please try again shortly." },
      { status: 500 }
    );
  }
}
