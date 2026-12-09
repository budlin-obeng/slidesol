import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimitAsync,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { logWarn } from "@/lib/logger";

const MAX_REPORT_BYTES = 16 * 1024;

function truncate(val: unknown, max = 250): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`csp-report:ip:${ip}`, 60, 60_000);
  if (!limit.allowed) {
    return rateLimitResponse(limit.retryAfterSeconds);
  }

  const contentLength = Number.parseInt(
    request.headers.get("content-length") || "0",
    10
  );
  if (Number.isFinite(contentLength) && contentLength > MAX_REPORT_BYTES) {
    return new NextResponse(null, { status: 413 });
  }

  try {
    const raw = await request.text();
    if (!raw || raw.length > MAX_REPORT_BYTES) {
      return new NextResponse(null, { status: 204 });
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    const report =
      (parsed["csp-report"] as Record<string, unknown> | undefined) || parsed;

    logWarn("csp_violation_report", {
      documentUri: truncate(report["document-uri"] ?? report.documentURL),
      violatedDirective: truncate(
        report["violated-directive"] ?? report.violatedDirective
      ),
      effectiveDirective: truncate(
        report["effective-directive"] ?? report.effectiveDirective
      ),
      blockedUri: truncate(report["blocked-uri"] ?? report.blockedURL),
      disposition: truncate(report.disposition, 32),
      statusCode:
        typeof report["status-code"] === "number"
          ? report["status-code"]
          : undefined,
    });
  } catch {
    // Ignore malformed browser telemetry payloads
  }

  return new NextResponse(null, { status: 204 });
}
