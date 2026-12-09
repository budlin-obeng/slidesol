import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { getSession } from "@/lib/auth";
import User from "@/models/User";
import Order from "@/models/Order";
import Review from "@/models/Review";
import ReturnRequest from "@/models/ReturnRequest";
import BackInStockAlert from "@/models/BackInStockAlert";
import NewsletterSubscriber from "@/models/NewsletterSubscriber";

const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
};

export async function GET() {
  const session = await getSession();
  if (!session || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return NextResponse.json(
      { error: "Sign in required." },
      { status: 401, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }

  try {
    await connectDB();
    const user = await User.findById(session.userId)
      .select("-passwordHash -tokenVersion -__v")
      .populate("wishlist", "productCode name slug priceGHS")
      .lean();

    if (!user) {
      return NextResponse.json(
        { error: "Account not found." },
        { status: 404, headers: NO_STORE_PRIVATE_HEADERS }
      );
    }

    const normalizedEmail = (user.email || session.email || "")
      .trim()
      .toLowerCase();
    const hasVerifiedRealEmail =
      Boolean(normalizedEmail) &&
      !normalizedEmail.endsWith(".slidesol.local");

    const orderQuery = hasVerifiedRealEmail
      ? {
          $or: [
            { userId: user._id },
            { "customer.email": normalizedEmail },
          ],
        }
      : { userId: user._id };

    const returnQuery = hasVerifiedRealEmail
      ? {
          $or: [
            { userId: user._id },
            { customerEmail: normalizedEmail },
          ],
        }
      : { userId: user._id };

    const [
      orders,
      reviews,
      returnRequests,
      backInStockAlerts,
      newsletterSubscriptions,
    ] = await Promise.all([
      Order.find(orderQuery)
        .select("-notifications -__v")
        .sort({ createdAt: -1 })
        .lean(),
      Review.find({ userId: user._id })
        .select("-__v")
        .sort({ createdAt: -1 })
        .lean(),
      ReturnRequest.find(returnQuery)
        .select("-__v")
        .sort({ createdAt: -1 })
        .lean(),
      hasVerifiedRealEmail
        ? BackInStockAlert.find({ email: normalizedEmail })
            .select("-__v")
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve([]),
      hasVerifiedRealEmail
        ? NewsletterSubscriber.find({ email: normalizedEmail })
            .select("-__v")
            .lean()
        : Promise.resolve([]),
    ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      controller: "SLIDESOL",
      dpoContact: "privacy@slidesol.com",
      legalReference:
        "Ghana Data Protection Act, 2012 (Act 843) & GDPR Articles 15 and 20",
      profile: user,
      orders,
      reviews,
      returnRequests,
      subscriptions: {
        newsletter: newsletterSubscriptions,
        backInStockAlerts,
      },
    };

    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store, private",
        "Content-Disposition": 'attachment; filename="slidesol-my-data.json"',
      },
    });
  } catch (error) {
    console.error("Account data export error:", error);
    return NextResponse.json(
      { error: "Unable to export your data right now. Please try again." },
      { status: 500, headers: NO_STORE_PRIVATE_HEADERS }
    );
  }
}
