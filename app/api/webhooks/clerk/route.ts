import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { isAdminEmail } from "@/lib/auth";
import { logInfo, logSecurityAlert, logWarn } from "@/lib/logger";

const TIMESTAMP_TOLERANCE_SECONDS = 300; // 5 minutes

interface ClerkEmailAddress {
  id: string;
  email_address: string;
  verification?: { status?: string };
}

interface ClerkPhoneNumber {
  id: string;
  phone_number: string;
}

interface ClerkUserPayload {
  id?: string;
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
  primary_email_address_id?: string | null;
  email_addresses?: ClerkEmailAddress[];
  primary_phone_number_id?: string | null;
  phone_numbers?: ClerkPhoneNumber[];
  public_metadata?: Record<string, unknown>;
}

interface ClerkWebhookEvent {
  type?: string;
  data?: ClerkUserPayload;
}

function getWebhookSecretBytes(): Buffer | null {
  const raw = (process.env.CLERK_WEBHOOK_SECRET || "").trim();
  if (!raw || /replace[_-]with/i.test(raw)) {
    return null;
  }
  const encoded = raw.startsWith("whsec_") ? raw.slice("whsec_".length) : raw;
  return Buffer.from(encoded, "base64");
}

function timingSafeBase64Equal(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifySvixSignature(
  rawBody: string,
  svixId: string,
  svixTimestamp: string,
  svixSignature: string,
  secretBytes: Buffer
): { ok: boolean; reason?: string } {
  const timestampSec = Number.parseInt(svixTimestamp, 10);
  if (!Number.isFinite(timestampSec)) {
    return { ok: false, reason: "invalid_timestamp" };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > TIMESTAMP_TOLERANCE_SECONDS) {
    return { ok: false, reason: "timestamp_out_of_tolerance" };
  }

  const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac("sha256", secretBytes)
    .update(signedContent)
    .digest("base64");

  const candidates = svixSignature
    .split(" ")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const [version, signature] = candidate.split(",", 2);
    if (version === "v1" && signature && timingSafeBase64Equal(signature, expectedSig)) {
      return { ok: true };
    }
  }

  return { ok: false, reason: "signature_mismatch" };
}

async function syncClerkUserUpsert(data: ClerkUserPayload): Promise<void> {
  const clerkId = (data.id || "").trim();
  if (!clerkId) return;

  const emails = data.email_addresses || [];
  const primaryEmailObj =
    emails.find((entry) => entry.id === data.primary_email_address_id) ||
    emails[0];
  const rawEmail = (primaryEmailObj?.email_address || "").trim().toLowerCase();
  const emailVerified = primaryEmailObj?.verification?.status === "verified";
  const resolvedEmail =
    emailVerified && rawEmail ? rawEmail : `${clerkId}@clerk.slidesol.local`;

  const nameParts = [data.first_name, data.last_name]
    .map((part) => (part || "").trim())
    .filter(Boolean);
  const derivedFullName =
    nameParts.join(" ") ||
    (data.username || "").trim() ||
    (rawEmail ? rawEmail.split("@")[0] : "SLIDESOL Client");

  const phones = data.phone_numbers || [];
  const primaryPhoneObj =
    phones.find((entry) => entry.id === data.primary_phone_number_id) ||
    phones[0];
  const clerkPhone = (primaryPhoneObj?.phone_number || "").trim();

  const publicMetadata = data.public_metadata || {};
  const shouldBeAdmin =
    publicMetadata.role === "admin" ||
    (emailVerified && isAdminEmail(rawEmail));
  const resolvedRole: "customer" | "admin" = shouldBeAdmin
    ? "admin"
    : "customer";

  await connectDB();

  let dbUser = await User.findOne({ clerkId });
  if (!dbUser && emailVerified && rawEmail) {
    dbUser = await User.findOne({ email: rawEmail });
  }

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
    if (derivedFullName && dbUser.fullName !== derivedFullName) {
      dbUser.fullName = derivedFullName;
      modified = true;
    }
    if (clerkPhone && dbUser.phone !== clerkPhone) {
      dbUser.phone = clerkPhone;
      modified = true;
    }
    if (modified) {
      await dbUser.save();
    }
    return;
  }

  try {
    await User.create({
      clerkId,
      fullName: derivedFullName,
      email: resolvedEmail,
      passwordHash: "",
      phone: clerkPhone,
      role: resolvedRole,
      tokenVersion: 0,
    });
  } catch (createErr: unknown) {
    const mongoErr = createErr as { code?: number };
    if (mongoErr?.code !== 11000) {
      throw createErr;
    }
  }
}

export async function POST(request: NextRequest) {
  const secretBytes = getWebhookSecretBytes();
  if (!secretBytes) {
    logWarn("clerk_webhook_unconfigured");
    return NextResponse.json(
      { error: "Clerk webhook secret is not configured." },
      { status: 503 }
    );
  }

  const svixId = request.headers.get("svix-id") || "";
  const svixTimestamp = request.headers.get("svix-timestamp") || "";
  const svixSignature = request.headers.get("svix-signature") || "";

  if (!svixId || !svixTimestamp || !svixSignature) {
    logSecurityAlert("clerk_webhook_missing_headers", {
      hasId: Boolean(svixId),
      hasTimestamp: Boolean(svixTimestamp),
      hasSignature: Boolean(svixSignature),
    });
    return NextResponse.json(
      { error: "Missing Svix signature headers." },
      { status: 400 }
    );
  }

  const rawBody = await request.text();
  const verified = verifySvixSignature(
    rawBody,
    svixId,
    svixTimestamp,
    svixSignature,
    secretBytes
  );

  if (!verified.ok) {
    logSecurityAlert("clerk_webhook_signature_invalid", {
      reason: verified.reason,
      svixId,
    });
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let event: ClerkWebhookEvent;
  try {
    event = JSON.parse(rawBody) as ClerkWebhookEvent;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const eventType = event.type || "";
  const data = event.data || {};

  try {
    if (eventType === "user.created" || eventType === "user.updated") {
      await syncClerkUserUpsert(data);
      logInfo("clerk_webhook_user_synced", {
        eventType,
        clerkId: data.id || "",
      });
    } else if (eventType === "user.deleted") {
      const clerkId = (data.id || "").trim();
      if (clerkId) {
        await connectDB();
        await User.deleteOne({ clerkId });
        logInfo("clerk_webhook_user_deleted", { clerkId });
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    logWarn("clerk_webhook_processing_error", {
      eventType,
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: "Failed to process webhook event." },
      { status: 500 }
    );
  }
}
