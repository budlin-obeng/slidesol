import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { logInfo } from "@/lib/logger";

const WebVitalSchema = z.object({
  name: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]),
  value: z.number().finite().min(0).max(600_000),
  rating: z.enum(["good", "needs-improvement", "poor"]).optional().default("good"),
  pathname: z.string().trim().min(1).max(200),
  connection: z.string().trim().min(1).max(32).optional().default("unknown"),
});

function sanitizePathname(raw: string): string {
  const withoutQuery = raw.split(/[?#]/)[0] || "/";
  const normalized = withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
  return normalized.replace(/[^\w\-./]/g, "").slice(0, 200) || "/";
}

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rateLimit = await checkRateLimitAsync(`telemetry:vitals:${clientIp}`, {
    limit: 60,
    windowMs: 60_000,
  });

  if (!rateLimit.allowed) {
    return rateLimitResponse(
      rateLimit.retryAfterSeconds,
      "Telemetry rate limit exceeded."
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = WebVitalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid web vital metric." },
      { status: 400 }
    );
  }

  const { name, value, rating, pathname, connection } = parsed.data;

  logInfo("web_vital", {
    name,
    value: Number(value.toFixed(name === "CLS" ? 4 : 2)),
    rating,
    pathname: sanitizePathname(pathname),
    connection: connection.replace(/[^\w\-./]/g, "").slice(0, 32) || "unknown",
  });

  return new NextResponse(null, { status: 204 });
}
