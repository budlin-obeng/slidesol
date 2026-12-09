import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await connectDB();
    const db = mongoose.connection.db;
    if (!db) {
      throw new Error("Database handle unavailable.");
    }
    await db.admin().ping();

    return NextResponse.json(
      { status: "ok", timestamp },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error("Health check DB error:", error);
    return NextResponse.json(
      { status: "degraded", timestamp },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
