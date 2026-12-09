import crypto from "node:crypto";
import { connectDB } from "@/lib/db";
import AdminAuditLog from "@/models/AdminAuditLog";
import { logWarn } from "@/lib/logger";

export interface AdminAuditInput {
  actorClerkId?: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  summary: string;
  ip?: string;
}

function hashIpForAudit(ip?: string): string {
  const cleaned = (ip || "").trim();
  if (!cleaned) return "";
  const salt = process.env.CLERK_SECRET_KEY || "slidesol-audit-salt";
  return crypto
    .createHash("sha256")
    .update(`${cleaned}:${salt}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Append-only admin audit recorder. Strictly non-throwing so an audit write
 * failure never breaks an already-completed admin mutation.
 */
export async function recordAdminAudit(input: AdminAuditInput): Promise<void> {
  try {
    await connectDB();
    await AdminAuditLog.create({
      actorClerkId: (input.actorClerkId || "").trim(),
      actorEmail: input.actorEmail.trim().toLowerCase(),
      action: input.action.trim().slice(0, 120),
      resourceType: input.resourceType.trim().slice(0, 80),
      resourceId: input.resourceId.trim().slice(0, 160),
      summary: input.summary.trim().slice(0, 500),
      ipHash: hashIpForAudit(input.ip),
    });
  } catch (error) {
    logWarn("admin_audit_record_failed", {
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}
