import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { getSession, isClerkConfiguredServer } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";

export async function GET() {
  const clerkConfigured = isClerkConfiguredServer();
  const session = await getSession();

  if (!session || !mongoose.Types.ObjectId.isValid(session.userId)) {
    return NextResponse.json({ user: null, clerkConfigured });
  }

  try {
    await connectDB();
    const user = await User.findById(session.userId)
      .select("-passwordHash")
      .populate("wishlist", "-__v")
      .lean();
    if (!user) {
      return NextResponse.json({ user: null, clerkConfigured });
    }
    if (
      session.provider !== "clerk" &&
      (user.tokenVersion ?? 0) !== session.tokenVersion
    ) {
      return NextResponse.json({ user: null, clerkConfigured });
    }

    return NextResponse.json({
      clerkConfigured,
      user: {
        id: String(user._id),
        clerkId: user.clerkId || session.clerkId || undefined,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        birthday: user.birthday,
        birthdayLocked: Boolean(user.birthdayLocked),
        wishlist: user.wishlist || [],
        savedAddresses: user.savedAddresses || [],
        role: user.role,
        provider: session.provider || "local",
      },
    });
  } catch {
    return NextResponse.json({ user: null, clerkConfigured });
  }
}
