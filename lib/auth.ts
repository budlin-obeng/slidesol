import { cache } from "react";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { cookies } from "next/headers";
import { auth, currentUser } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import User, { IUser } from "@/models/User";
import { logError } from "@/lib/logger";

export const SESSION_COOKIE_NAME = "slidesol_session";

// Valid 60-char bcrypt hash used to normalize timing when verifying legacy hashes
const DUMMY_PASSWORD_HASH =
  "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

export interface SessionPayload {
  userId: string;
  clerkId?: string;
  email: string;
  fullName: string;
  role: "customer" | "admin";
  tokenVersion: number;
  provider?: "clerk" | "local";
}

// Opt-in: set STRICT_PRODUCTION_KEYS="true" in Vercel once live keys are in place.
// (Not tied to VERCEL_ENV so demo deployments with test keys can build and run.)
export function isStrictProductionMode(): boolean {
  return process.env.STRICT_PRODUCTION_KEYS === "true";
}

/**
 * Enforces live Clerk & Paystack keys ONLY when STRICT_PRODUCTION_KEYS==="true".
 * Test keys pass cleanly otherwise (local dev and demo deployments).
 */
export function assertProductionKeysValid(): void {
  if (!isStrictProductionMode()) {
    return;
  }

  const violations: string[] = [];

  const clerkPk = (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "").trim();
  const clerkSk = (process.env.CLERK_SECRET_KEY || "").trim();
  const paystackSk = (process.env.PAYSTACK_SECRET_KEY || "").trim();
  const paystackPk = (process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || "").trim();

  if (!clerkPk.startsWith("pk_live_")) {
    violations.push("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY must use a pk_live_* key");
  }
  if (!clerkSk.startsWith("sk_live_")) {
    violations.push("CLERK_SECRET_KEY must use an sk_live_* key");
  }
  if (!paystackSk.startsWith("sk_live_")) {
    violations.push("PAYSTACK_SECRET_KEY must use an sk_live_* key");
  }
  if (paystackPk && !paystackPk.startsWith("pk_live_")) {
    violations.push("NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY must use a pk_live_* key");
  }

  if (violations.length > 0) {
    throw new Error(
      `Strict production key check failed: ${violations.join("; ")}.`
    );
  }
}

export function isClerkConfiguredServer(): boolean {
  const secretKey = (process.env.CLERK_SECRET_KEY || "").trim();
  const publishableKey = (
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || ""
  ).trim();
  return secretKey.startsWith("sk_") && publishableKey.startsWith("pk_");
}

const BUILTIN_ADMIN_EMAILS = ["nmrnatty@gmail.com"];

export function isAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  if (BUILTIN_ADMIN_EMAILS.includes(normalized)) {
    return true;
  }

  const raw = process.env.ADMIN_EMAILS || "";
  const adminEmails = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  return adminEmails.includes(normalized);
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "JWT_SECRET must be configured and at least 32 characters long."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash?: string | null
): Promise<boolean> {
  if (!hash) {
    await verifyDummyPassword(password);
    return false;
  }
  return bcrypt.compare(password, hash);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  const expiration = payload.role === "admin" ? "8h" : "14d";
  return new SignJWT({
    userId: payload.userId,
    email: payload.email,
    fullName: payload.fullName,
    role: payload.role,
    tokenVersion: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiration)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      requiredClaims: ["exp"],
    });
    if (
      typeof payload.userId === "string" &&
      typeof payload.email === "string" &&
      typeof payload.fullName === "string" &&
      (payload.role === "customer" || payload.role === "admin") &&
      typeof payload.tokenVersion === "number"
    ) {
      return {
        userId: payload.userId,
        email: payload.email,
        fullName: payload.fullName,
        role: payload.role,
        tokenVersion: payload.tokenVersion,
        provider: "local",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  const maxAge =
    payload.role === "admin" ? 60 * 60 * 8 : 60 * 60 * 24 * 14;
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

async function getClerkSyncedSession(): Promise<SessionPayload | null> {
  assertProductionKeysValid();

  if (!isClerkConfiguredServer()) {
    return null;
  }

  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return null;
    }

    const clerkUser = await currentUser();
    if (!clerkUser) {
      return null;
    }

    const primaryEmailObj =
      clerkUser.emailAddresses.find(
        (entry) => entry.id === clerkUser.primaryEmailAddressId
      ) || clerkUser.emailAddresses[0];
    const rawEmail = (primaryEmailObj?.emailAddress || "").trim().toLowerCase();
    const emailVerified = primaryEmailObj?.verification?.status === "verified";
    const resolvedEmail =
      emailVerified && rawEmail ? rawEmail : `${clerkId}@clerk.slidesol.local`;

    const nameParts = [clerkUser?.firstName, clerkUser?.lastName]
      .map((part) => (part || "").trim())
      .filter(Boolean);
    const derivedFullName =
      nameParts.join(" ") ||
      clerkUser?.fullName?.trim() ||
      clerkUser?.username?.trim() ||
      (rawEmail ? rawEmail.split("@")[0] : "SLIDESOL Client");

    const primaryPhoneObj =
      clerkUser?.phoneNumbers?.find(
        (entry) => entry.id === clerkUser.primaryPhoneNumberId
      ) || clerkUser?.phoneNumbers?.[0];
    const clerkPhone = (primaryPhoneObj?.phoneNumber || "").trim();

    const publicMetadata = (clerkUser?.publicMetadata || {}) as Record<
      string,
      unknown
    >;
    const clerkRoleIsAdmin = publicMetadata.role === "admin";

    await connectDB();

    let dbUser: IUser | null = await User.findOne({ clerkId });
    if (!dbUser && emailVerified && rawEmail) {
      dbUser = await User.findOne({ email: rawEmail });
    }

    const shouldBeAdmin =
      clerkRoleIsAdmin || (emailVerified && isAdminEmail(rawEmail));
    const resolvedRole: "customer" | "admin" = shouldBeAdmin
      ? "admin"
      : "customer";

    if (dbUser) {
      let modified = false;
      if (dbUser.clerkId !== clerkId) {
        dbUser.clerkId = clerkId;
        modified = true;
      }
      if (emailVerified && rawEmail && dbUser.email !== rawEmail) {
        const emailOwner = await User.findOne({
          email: rawEmail,
          _id: { $ne: dbUser._id },
        })
          .select("_id")
          .lean();
        if (!emailOwner) {
          dbUser.email = rawEmail;
          modified = true;
        }
      }
      if (dbUser.role !== resolvedRole) {
        dbUser.role = resolvedRole;
        modified = true;
      }
      if (!dbUser.fullName && derivedFullName) {
        dbUser.fullName = derivedFullName;
        modified = true;
      }
      if (!dbUser.phone && clerkPhone) {
        dbUser.phone = clerkPhone;
        modified = true;
      }
      if (modified) {
        await dbUser.save();
      }
    } else {
      try {
        dbUser = await User.create({
          clerkId,
          fullName: derivedFullName,
          email: resolvedEmail,
          passwordHash: "",
          phone: clerkPhone,
          role: resolvedRole,
          tokenVersion: 0,
        });
      } catch (createError: unknown) {
        const mongoError = createError as { code?: number };
        if (mongoError?.code === 11000) {
          dbUser =
            (await User.findOne({ clerkId })) ||
            (emailVerified && rawEmail
              ? await User.findOne({ email: rawEmail })
              : null);
        } else {
          throw createError;
        }
      }
    }

    if (!dbUser) {
      return null;
    }

    return {
      userId: String(dbUser._id),
      clerkId,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role,
      tokenVersion: dbUser.tokenVersion ?? 0,
      provider: "clerk",
    };
  } catch (error) {
    logError("clerk_session_sync_error", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

export const getSession = cache(async (): Promise<SessionPayload | null> => {
  return getClerkSyncedSession();
});

export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return null;
  }

  if (!mongoose.Types.ObjectId.isValid(session.userId)) {
    return null;
  }

  try {
    await connectDB();
    const user = await User.findById(session.userId)
      .select("role tokenVersion email fullName clerkId")
      .lean();
    if (!user || user.role !== "admin") {
      return null;
    }

    return {
      userId: String(user._id),
      ...(user.clerkId || session.clerkId
        ? { clerkId: user.clerkId || session.clerkId }
        : {}),
      email: user.email,
      fullName: user.fullName,
      role: "admin",
      tokenVersion: user.tokenVersion ?? 0,
      provider: "clerk",
    };
  } catch {
    return null;
  }
}
