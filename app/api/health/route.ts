import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";

export async function GET() {
  try {
    await connectDB();
    return NextResponse.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error("Health check DB error:", error);
    return NextResponse.json(
      {
        status: "degraded",
        database: "disconnected",
      },
      { status: 503 }
    );
  }
}
