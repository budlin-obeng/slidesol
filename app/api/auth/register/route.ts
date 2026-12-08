import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  peekRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";

const REGISTER_RATE_LIMIT = {
  limit: 5,
  windowMs: 15 * 60_000,
};

const MAX_DAYS_BY_MONTH: Record<number, number> = {
  1: 31,
  2: 29,
  3: 31,
  4: 30,
  5: 31,
  6: 30,
  7: 31,
  8: 31,
  9: 30,
  10: 31,
  11: 30,
  12: 31,
};

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(72),
  phone: z.string().trim().max(30).optional().default(""),
  birthdayMonth: z.number().int().min(1).max(12).optional(),
  birthdayDay: z.number().int().min(1).max(31).optional(),
});

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const ipStatus = peekRateLimit(
    `auth:register:ip:${ip}`,
    REGISTER_RATE_LIMIT
  );
  if (!ipStatus.allowed) {
    return rateLimitResponse(
      ipStatus.retryAfterSeconds,
      "Too many registration attempts. Please try again later."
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

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Please complete all required fields. Password must be between 8 and 72 characters.",
        },
        { status: 400 }
      );
    }

    const { birthdayMonth, birthdayDay } = parsed.data;
    if ((birthdayMonth && !birthdayDay) || (!birthdayMonth && birthdayDay)) {
      return NextResponse.json(
        { error: "Please provide both birthday month and day." },
        { status: 400 }
      );
    }

    let birthday: { month: number; day: number } | undefined;
    if (birthdayMonth && birthdayDay) {
      const maxDay = MAX_DAYS_BY_MONTH[birthdayMonth] ?? 31;
      if (birthdayDay > maxDay) {
        return NextResponse.json(
          { error: "Please select a valid calendar date for your birthday." },
          { status: 400 }
        );
      }
      birthday = { month: birthdayMonth, day: birthdayDay };
    }

    const ipLimit = checkRateLimit(
      `auth:register:ip:${ip}`,
      REGISTER_RATE_LIMIT
    );
    if (!ipLimit.allowed) {
      return rateLimitResponse(
        ipLimit.retryAfterSeconds,
        "Too many registration attempts. Please try again later."
      );
    }

    await connectDB();
    const email = parsed.data.email.toLowerCase();
    const existing = await User.findOne({ email });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    let user;
    try {
      user = await User.create({
        fullName: parsed.data.fullName,
        email,
        passwordHash,
        phone: parsed.data.phone,
        ...(birthday ? { birthday } : {}),
        birthdayLocked: Boolean(birthday),
        role: "customer",
        tokenVersion: 0,
      });
    } catch (createError: unknown) {
      const mongoError = createError as { code?: number };
      if (mongoError?.code === 11000) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      throw createError;
    }

    await setSessionCookie({
      userId: String(user._id),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
    });

    return NextResponse.json(
      {
        user: {
          id: String(user._id),
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          ...(birthday ? { birthday } : {}),
          birthdayLocked: Boolean(user.birthdayLocked),
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Registration is temporarily unavailable. Please try again shortly." },
      { status: 500 }
    );
  }
}
