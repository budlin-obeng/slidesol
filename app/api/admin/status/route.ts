import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { requireAdminSession } from "@/lib/auth";
import { isPlaceholderValue } from "@/lib/notifications";

export const dynamic = "force-dynamic";

function isConfiguredValue(value: string | undefined): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed) return false;
  if (isPlaceholderValue(trimmed)) return false;
  return true;
}

export async function GET() {
  const admin = await requireAdminSession();
  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required." },
      { status: 401 }
    );
  }

  let mongodb = false;
  try {
    await connectDB();
    mongodb = true;
  } catch {
    mongodb = false;
  }

  const clerkPub = (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "").trim();
  const clerkSecret = (process.env.CLERK_SECRET_KEY || "").trim();
  const clerk =
    isConfiguredValue(clerkPub) &&
    clerkPub.startsWith("pk_") &&
    isConfiguredValue(clerkSecret) &&
    clerkSecret.startsWith("sk_");

  const paystack =
    isConfiguredValue(process.env.PAYSTACK_SECRET_KEY) &&
    isConfiguredValue(process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY);

  const cloudinary =
    isConfiguredValue(process.env.CLOUDINARY_CLOUD_NAME) &&
    isConfiguredValue(process.env.CLOUDINARY_API_KEY) &&
    isConfiguredValue(process.env.CLOUDINARY_API_SECRET);

  const email = isConfiguredValue(process.env.RESEND_API_KEY);
  const sms =
    (process.env.SMS_PROVIDER || "").trim().toLowerCase() === "arkesel" &&
    isConfiguredValue(process.env.SMS_API_KEY);
  const dhlWebhook = isConfiguredValue(process.env.DHL_WEBHOOK_SECRET);
  const speedafWebhook = isConfiguredValue(process.env.SPEEDAF_WEBHOOK_SECRET);

  return NextResponse.json(
    {
      mongodb,
      clerk,
      paystack,
      cloudinary,
      email,
      sms,
      dhlWebhook,
      speedafWebhook,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
