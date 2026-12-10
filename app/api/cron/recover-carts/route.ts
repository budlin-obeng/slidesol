import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Cart, { ICartItem } from "@/models/Cart";
import Order from "@/models/Order";
import { isPlaceholderValue } from "@/lib/notifications";
import { SITE_CONFIG } from "@/lib/site-config";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

const MAX_CARTS_PER_RUN = 25;
const MIN_ABANDONED_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_ABANDONED_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function isAuthorizedCronRequest(
  authHeader: string | null,
  expectedSecret: string
): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided) {
    return false;
  }

  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  const expectedDigest = crypto
    .createHash("sha256")
    .update(expectedSecret)
    .digest();

  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildRecoveryEmailContent(items: ICartItem[], checkoutUrl: string) {
  const displayItems = items.slice(0, 5);
  const remainingCount = Math.max(0, items.length - displayItems.length);
  const subtotalGHS = items.reduce(
    (sum, item) => sum + item.priceGHS * item.quantity,
    0
  );

  const itemLinesText = displayItems
    .map(
      (item) =>
        `• ${item.name} — ${item.color}, EU ${item.size} (Qty ${item.quantity}) — GHS ${(item.priceGHS * item.quantity).toLocaleString("en-GH")}`
    )
    .join("\n");

  const extraLineText =
    remainingCount > 0 ? `\n• + ${remainingCount} additional pair(s)` : "";

  const text = [
    "SLIDESOL",
    "",
    "Your selection is still waiting for you.",
    "",
    "We have set aside the pieces from your recent visit. Whenever you are ready, you may return to complete your order with seamless Ghana delivery, showroom pickup, or international DHL Express shipping.",
    "",
    itemLinesText + extraLineText,
    "",
    `Estimated Subtotal: GHS ${subtotalGHS.toLocaleString("en-GH")}`,
    "",
    `Return to your bag: ${checkoutUrl}`,
    "",
    `Client Services: ${SITE_CONFIG.contact.email} · ${SITE_CONFIG.contact.phone}`,
  ].join("\n");

  const itemRowsHtml = displayItems
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #EAE4DC;font-size:14px;color:#111111;">
          <div style="font-weight:500;">${escapeHtml(item.name)}</div>
          <div style="font-size:12px;color:#6E675F;margin-top:2px;">${escapeHtml(item.color)} &middot; EU ${escapeHtml(item.size)} &middot; Qty ${item.quantity}</div>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #EAE4DC;text-align:right;font-size:14px;color:#111111;white-space:nowrap;">
          GHS ${(item.priceGHS * item.quantity).toLocaleString("en-GH")}
        </td>
      </tr>`
    )
    .join("");

  const extraRowHtml =
    remainingCount > 0
      ? `<tr><td colspan="2" style="padding:10px 0;font-size:12px;color:#6E675F;">+ ${remainingCount} additional piece(s) in your bag</td></tr>`
      : "";

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F7F4EF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#111111;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F4EF;padding:40px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #EAE4DC;padding:40px 36px;">
            <tr>
              <td style="text-align:center;padding-bottom:28px;border-bottom:1px solid #EAE4DC;">
                <div style="font-size:18px;letter-spacing:0.28em;font-weight:500;color:#111111;">SLIDESOL</div>
              </td>
            </tr>
            <tr>
              <td style="padding-top:32px;">
                <p style="margin:0 0 12px 0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#8A7E72;">Saved Selection</p>
                <h1 style="margin:0 0 16px 0;font-size:24px;font-weight:400;line-height:1.3;color:#111111;">Your pieces are still waiting.</h1>
                <p style="margin:0 0 28px 0;font-size:14px;line-height:1.65;color:#55504A;">
                  We have kept your recent selection ready for you. Return anytime to complete checkout with domestic Ghana delivery, showroom pickup, or international DHL Express shipping.
                </p>
              </td>
            </tr>
            <tr>
              <td>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  ${itemRowsHtml}
                  ${extraRowHtml}
                  <tr>
                    <td style="padding-top:16px;font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#6E675F;">Subtotal</td>
                    <td style="padding-top:16px;text-align:right;font-size:15px;font-weight:500;color:#111111;">GHS ${subtotalGHS.toLocaleString("en-GH")}</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding-top:32px;text-align:center;">
                <a href="${escapeHtml(checkoutUrl)}" style="display:inline-block;background-color:#111111;color:#FFFFFF;text-decoration:none;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;padding:15px 32px;">
                  Return to Checkout
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding-top:36px;border-top:1px solid #EAE4DC;margin-top:36px;text-align:center;font-size:12px;line-height:1.6;color:#8A7E72;">
                SLIDESOL Client Services &middot; ${escapeHtml(SITE_CONFIG.contact.email)}<br />
                ${escapeHtml(SITE_CONFIG.contact.hours)}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { text, html };
}

async function handleRecoverCarts(request: NextRequest) {
  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret || isPlaceholderValue(cronSecret)) {
    return jsonResponse(
      { error: "Cron secret is not configured." },
      503
    );
  }

  if (
    !isAuthorizedCronRequest(request.headers.get("authorization"), cronSecret)
  ) {
    return jsonResponse({ error: "Unauthorized." }, 401);
  }

  try {
    await connectDB();

    const now = Date.now();
    const minAgeCutoff = new Date(now - MIN_ABANDONED_AGE_MS);
    const maxAgeCutoff = new Date(now - MAX_ABANDONED_AGE_MS);

    const abandonedCarts = await Cart.find({
      "items.0": { $exists: true },
      email: { $type: "string", $ne: "" },
      recoveryEmailSentAt: null,
      updatedAt: {
        $lte: minAgeCutoff,
        $gte: maxAgeCutoff,
      },
    })
      .sort({ updatedAt: 1 })
      .limit(MAX_CARTS_PER_RUN)
      .lean();

    const checked = abandonedCarts.length;

    const validEmailCandidates = Array.from(
      new Set(
        abandonedCarts
          .map((cart) => (cart.email || "").trim().toLowerCase())
          .filter((email) => EMAIL_REGEX.test(email))
      )
    );

    const recentlyPaidEmails = new Set<string>();
    if (validEmailCandidates.length > 0) {
      const paidEmails = await Order.distinct("customer.email", {
        "customer.email": { $in: validEmailCandidates },
        "payment.status": "Paid",
        $or: [
          { "payment.paidAt": { $gte: maxAgeCutoff } },
          { createdAt: { $gte: maxAgeCutoff } },
        ],
      });
      for (const email of paidEmails) {
        if (typeof email === "string") {
          recentlyPaidEmails.add(email.trim().toLowerCase());
        }
      }
    }

    const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
    const resendConfigured =
      Boolean(resendApiKey) && !isPlaceholderValue(resendApiKey);

    let sent = 0;
    let skipped = 0;
    const processedEmails = new Set<string>();

    const baseSiteUrl = SITE_CONFIG.url.replace(/\/+$/, "");
    const checkoutUrl = `${baseSiteUrl}/checkout`;

    for (const cart of abandonedCarts) {
      const email = (cart.email || "").trim().toLowerCase();
      if (!email || !EMAIL_REGEX.test(email)) {
        skipped += 1;
        continue;
      }

      if (recentlyPaidEmails.has(email) || processedEmails.has(email)) {
        skipped += 1;
        continue;
      }

      processedEmails.add(email);

      if (!resendConfigured) {
        continue;
      }

      const { text, html } = buildRecoveryEmailContent(cart.items, checkoutUrl);

      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "SLIDESOL <concierge@slidesol.com>",
            to: [email],
            subject: "Your SLIDESOL selection is waiting",
            text,
            html,
          }),
          signal: AbortSignal.timeout(10_000),
        });

        if (res.ok) {
          await Cart.updateOne(
            { _id: cart._id },
            { $set: { recoveryEmailSentAt: new Date() } }
          );
          sent += 1;
        } else {
          console.warn(
            `[SLIDESOL Cart Recovery Warning] cart=${String(cart._id)} status=${res.status}`
          );
        }
      } catch (sendErr) {
        console.warn(
          `[SLIDESOL Cart Recovery Warning] cart=${String(cart._id)} error=${sendErr instanceof Error ? sendErr.message : "request_failed"}`
        );
      }
    }

    return jsonResponse({
      checked,
      sent,
      skipped,
      resendConfigured,
    });
  } catch (error) {
    console.error("[SLIDESOL Recover Carts Cron Error]:", error);
    return jsonResponse(
      { error: "Failed to process abandoned cart recovery." },
      500
    );
  }
}

export async function GET(request: NextRequest) {
  return handleRecoverCarts(request);
}

export async function POST(request: NextRequest) {
  return handleRecoverCarts(request);
}
