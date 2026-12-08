import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import mongoose from "mongoose";
import {
  clearSessionCookie,
  isClerkConfiguredServer,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      const localSession = await verifySessionToken(token);
      if (
        localSession &&
        mongoose.Types.ObjectId.isValid(localSession.userId)
      ) {
        await connectDB();
        const filter =
          localSession.tokenVersion === 0
            ? {
                _id: localSession.userId,
                $or: [
                  { tokenVersion: 0 },
                  { tokenVersion: { $exists: false } },
                ],
              }
            : {
                _id: localSession.userId,
                tokenVersion: localSession.tokenVersion,
              };
        await User.updateOne(filter, { $inc: { tokenVersion: 1 } });
      }
    }
  } catch (error) {
    console.error("Logout token revocation error:", error);
  }

  await clearSessionCookie();
  return NextResponse.json({
    ok: true,
    clerkConfigured: isClerkConfiguredServer(),
  });
}
