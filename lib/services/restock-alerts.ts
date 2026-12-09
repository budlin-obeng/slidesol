import BackInStockAlert from "@/models/BackInStockAlert";
import { isPlaceholderValue } from "@/lib/notifications";

export interface RestockedVariantEntry {
  colorName: string;
  size: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
}

export function detectRestockedVariants(
  previousVariants: Array<{
    colorName: string;
    sizes: Array<{ size: string; stock: number }>;
  }>,
  nextVariants: Array<{
    colorName: string;
    sizes: Array<{ size: string; stock: number }>;
  }>
): RestockedVariantEntry[] {
  const prevStockMap = new Map<string, number>();
  for (const variant of previousVariants) {
    const colorKey = variant.colorName.trim().toLowerCase();
    for (const sizeEntry of variant.sizes) {
      const sizeKey = sizeEntry.size.trim().toLowerCase();
      prevStockMap.set(`${colorKey}::${sizeKey}`, sizeEntry.stock);
    }
  }

  const restocked: RestockedVariantEntry[] = [];
  for (const variant of nextVariants) {
    const colorKey = variant.colorName.trim().toLowerCase();
    for (const sizeEntry of variant.sizes) {
      const sizeKey = sizeEntry.size.trim().toLowerCase();
      const prevStock = prevStockMap.get(`${colorKey}::${sizeKey}`);
      if (prevStock !== undefined && prevStock <= 0 && sizeEntry.stock > 0) {
        restocked.push({
          colorName: variant.colorName.trim(),
          size: sizeEntry.size.trim(),
        });
      }
    }
  }

  return restocked;
}

export async function dispatchRestockAlerts(params: {
  productCode: string;
  productName: string;
  productSlug: string;
  restocked: RestockedVariantEntry[];
}): Promise<{ notifiedCount: number }> {
  if (!params.restocked.length) {
    return { notifiedCount: 0 };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || "").trim();
  const hasResendKey = Boolean(resendApiKey) && !isPlaceholderValue(resendApiKey);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const productUrl = `${siteUrl}/product/${encodeURIComponent(params.productSlug)}`;
  const normalizedCode = params.productCode.trim().toUpperCase();

  let notifiedCount = 0;

  for (const item of params.restocked) {
    try {
      const pendingAlerts = await BackInStockAlert.find({
        productCode: normalizedCode,
        color: {
          $regex: `^${escapeRegExp(item.colorName.trim())}$`,
          $options: "i",
        },
        size: {
          $regex: `^${escapeRegExp(item.size.trim())}$`,
          $options: "i",
        },
        notified: false,
      })
        .select("_id email color size")
        .limit(200)
        .lean();

      for (const alert of pendingAlerts) {
        // Atomically claim the alert so concurrent updates never double-send
        const claimed = await BackInStockAlert.findOneAndUpdate(
          { _id: alert._id, notified: false },
          { $set: { notified: true } },
          { new: true }
        );
        if (!claimed) continue;

        notifiedCount += 1;

        if (hasResendKey) {
          try {
            const res = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: process.env.EMAIL_FROM || "SLIDESOL <concierge@slidesol.com>",
                to: [claimed.email],
                subject: `Back in Stock — ${params.productName} (${item.colorName}, EU ${item.size})`,
                text: `Good news from SLIDESOL,\n\n${params.productName} in ${item.colorName} (EU ${item.size}) is back in stock.\n\nReserve your pair now: ${productUrl}\n\n— SLIDESOL Client Services`,
              }),
              signal: AbortSignal.timeout(8_000),
            });
            if (!res.ok) {
              console.warn(
                `[SLIDESOL Restock Email Warning] code=${normalizedCode} status=${res.status}`
              );
            }
          } catch (err) {
            console.warn(
              `[SLIDESOL Restock Email Warning] code=${normalizedCode} error=${err instanceof Error ? err.message : "request_failed"}`
            );
          }
        } else {
          console.info(
            `[SLIDESOL Restock Alert] to=${maskEmail(claimed.email)} product=${normalizedCode} color=${item.colorName} size=${item.size}`
          );
        }
      }
    } catch (err) {
      console.warn(
        `[SLIDESOL Restock Alert Error] product=${normalizedCode} color=${item.colorName} size=${item.size}`,
        err
      );
    }
  }

  return { notifiedCount };
}
