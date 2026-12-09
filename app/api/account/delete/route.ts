import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { clearSessionCookie, getSession } from "@/lib/auth";
import User from "@/models/User";
import Order from "@/models/Order";
import Review from "@/models/Review";
import ReturnRequest from "@/models/ReturnRequest";
import BackInStockAlert from "@/models/BackInStockAlert";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const deleteConfirmSchema = z.object({
  confirm: z.literal("DELETE"),
});

export async function DELETE(request: NextRequest) {
  const session = await getSession();
  if (!session || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Confirmation required. Send { "confirm": "DELETE" }.' },
      { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  const parsed = deleteConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Confirmation required. Type DELETE to confirm.' },
      { status: 400, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  try {
    await connectDB();
    const user = await User.findById(session.userId)
      .select("_id email tokenVersion")
      .lean();

    if (!user) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const userIdStr = String(user._id);
    const anonymizedEmail = `deleted-${userIdStr}@anonymized.slidesol.local`;
    const originalEmail = (user.email || session.email || "")
      .trim()
      .toLowerCase();
    const hasRealEmail =
      Boolean(originalEmail) && !originalEmail.endsWith(".slidesol.local");

    const orderFilter = hasRealEmail
      ? {
          $or: [
            { userId: user._id },
            { "customer.email": originalEmail },
          ],
        }
      : { userId: user._id };

    const returnFilter = hasRealEmail
      ? {
          $or: [
            { userId: user._id },
            { customerEmail: originalEmail },
          ],
        }
      : { userId: user._id };

    await Promise.all([
      User.updateOne(
        { _id: user._id },
        {
          $set: {
            fullName: "Deleted Client",
            email: anonymizedEmail,
            phone: "",
            passwordHash: "",
            savedAddresses: [],
            wishlist: [],
            birthdayLocked: false,
            tokenVersion: (user.tokenVersion ?? 0) + 1,
          },
          $unset: {
            clerkId: "",
            birthday: "",
          },
        }
      ),
      hasRealEmail
        ? NewsletterSubscriber.deleteMany({ email: originalEmail })
        : Promise.resolve(),
      hasRealEmail
        ? BackInStockAlert.deleteMany({ email: originalEmail })
        : Promise.resolve(),
      Review.updateMany(
        { userId: user._id },
        {
          $set: {
            authorName: "Anonymous Client",
            location: "",
          },
        }
      ),
      // Preserve anonymized financial totals and order numbers for Ghana GRA 6-year tax compliance
      Order.updateMany(orderFilter, {
        $set: {
          "customer.fullName": "Anonymized Client",
          "customer.email": anonymizedEmail,
          "customer.phone": "REDACTED",
          "customer.whatsapp": "",
          "shippingAddress.landmarkOrGps": "",
          "shippingAddress.streetAddress": "",
          "shippingAddress.postalCode": "",
          giftNote: "",
          notifications: [],
        },
      }),
      ReturnRequest.updateMany(returnFilter, {
        $set: {
          customerEmail: anonymizedEmail,
        },
      }),
    ]);

    try {
      await clearSessionCookie();
    } catch {
      // Ignore cookie clearing errors when using Clerk sessions
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Your SLIDESOL profile data has been anonymized.",
      },
      { status: 200, headers: NO_STORE_PRIVATE_HEADERS }
    );
  } catch (error) {
    console.error("Account anonymization error:", error);
    return NextResponse.json(
      { error: "Unable to anonymize your data right now. Please try again." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}
