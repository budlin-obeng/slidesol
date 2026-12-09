import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import mongoose, { Types } from "mongoose";
import Product, { IProduct } from "@/models/Product";
import Order, { IOrder, ITrackingEntry, TRACKING_STAGES } from "@/models/Order";
import DiscountCode from "@/models/DiscountCode";
import { dispatchOrderStageNotifications } from "@/lib/notifications";

export class CartValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CartValidationError";
  }
}

export interface CartValidationItem {
  productId: string;
  productCode?: string;
  color: string;
  size: string;
  quantity: number;
}

function toPlainTrackingEntry(entry: ITrackingEntry): ITrackingEntry {
  const maybeSubdoc = entry as ITrackingEntry & { toObject?: () => ITrackingEntry };
  return typeof maybeSubdoc.toObject === "function"
    ? maybeSubdoc.toObject()
    : {
        stage: entry.stage,
        note: entry.note,
        timestamp: entry.timestamp,
        completed: entry.completed,
      };
}

export async function validateAndPriceCart(items: CartValidationItem[]) {
  // Batch-fetch all requested products in a single query instead of sequential N+1 lookups
  const uniqueIds = new Set<string>();
  const uniqueCodes = new Set<string>();

  for (const item of items) {
    const rawId = String(item.productId || "").trim();
    const rawCode = String(item.productCode || "").trim().toUpperCase();
    if (mongoose.Types.ObjectId.isValid(rawId)) {
      uniqueIds.add(rawId);
    } else if (rawCode) {
      uniqueCodes.add(rawCode);
    } else {
      throw new CartValidationError("Selected slipper is no longer available.");
    }
  }

  const productById = new Map<string, IProduct>();
  const productByCode = new Map<string, IProduct>();

  const batchQueries: Promise<unknown>[] = [];
  if (uniqueIds.size > 0) {
    batchQueries.push(
      Product.find({ _id: { $in: Array.from(uniqueIds) } })
        .lean()
        .then((docs) => {
          for (const doc of docs as unknown as IProduct[]) {
            productById.set(String(doc._id), doc);
            if (doc.productCode) {
              productByCode.set(doc.productCode.toUpperCase(), doc);
            }
          }
        })
    );
  }
  if (uniqueCodes.size > 0) {
    batchQueries.push(
      Product.find({ productCode: { $in: Array.from(uniqueCodes) } })
        .lean()
        .then((docs) => {
          for (const doc of docs as unknown as IProduct[]) {
            productById.set(String(doc._id), doc);
            if (doc.productCode) {
              productByCode.set(doc.productCode.toUpperCase(), doc);
            }
          }
        })
    );
  }
  if (batchQueries.length > 0) {
    await Promise.all(batchQueries);
  }

  const aggregated = new Map<
    string,
    {
      product: IProduct;
      colorName: string;
      size: string;
      stockAvailable: number;
      quantity: number;
    }
  >();

  for (const item of items) {
    const rawId = String(item.productId || "").trim();
    const rawCode = String(item.productCode || "").trim().toUpperCase();

    const product = mongoose.Types.ObjectId.isValid(rawId)
      ? productById.get(rawId) ?? null
      : rawCode
        ? productByCode.get(rawCode) ?? null
        : null;

    if (!product) {
      throw new CartValidationError("Selected slipper is no longer available.");
    }

    const variant = product.variants.find(
      (v) => v.colorName.trim().toLowerCase() === item.color.trim().toLowerCase()
    );
    if (!variant) {
      throw new CartValidationError(`${product.name} (${item.color}) is unavailable.`);
    }

    const normalizedSize = item.size.trim();
    const sizeEntry = variant.sizes.find(
      (s) => s.size.trim().toLowerCase() === normalizedSize.toLowerCase()
    );
    if (!sizeEntry) {
      throw new CartValidationError(
        `${product.name} in EU ${normalizedSize} is unavailable.`
      );
    }

    const lineKey = `${String(product._id)}::${variant.colorName.trim().toLowerCase()}::${sizeEntry.size.trim().toLowerCase()}`;
    const existing = aggregated.get(lineKey);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      aggregated.set(lineKey, {
        product,
        colorName: variant.colorName,
        size: sizeEntry.size,
        stockAvailable: sizeEntry.stock,
        quantity: item.quantity,
      });
    }
  }

  const MAX_QUANTITY_PER_SKU = 20;
  const pricedItems = [];
  let subtotalGHS = 0;

  for (const entry of aggregated.values()) {
    if (entry.quantity > MAX_QUANTITY_PER_SKU) {
      throw new CartValidationError(
        `Maximum ${MAX_QUANTITY_PER_SKU} pairs per size allowed for ${entry.product.name} (${entry.colorName}, EU ${entry.size}).`
      );
    }

    if (entry.stockAvailable < entry.quantity) {
      throw new CartValidationError(
        entry.stockAvailable === 0
          ? `${entry.product.name} in EU ${entry.size} is out of stock.`
          : `Only ${entry.stockAvailable} pair(s) remaining for ${entry.product.name} in EU ${entry.size}.`
      );
    }

    subtotalGHS += entry.product.priceGHS * entry.quantity;
    pricedItems.push({
      productId: entry.product._id as Types.ObjectId,
      productCode: entry.product.productCode,
      name: entry.product.name,
      slug: entry.product.slug,
      image: entry.product.images.speaker,
      color: entry.colorName,
      size: entry.size,
      quantity: entry.quantity,
      unitPriceGHS: entry.product.priceGHS,
    });
  }

  return { pricedItems, subtotalGHS };
}

/**
 * Atomically marks an order as Paid and decrements variant/size inventory once.
 * Verifies every item's atomic decrement succeeded; rolls back and flags oversold
 * orders if stock was exhausted mid-checkout.
 * Safe against concurrent Paystack verify + webhook calls.
 */
export async function finalizePaidOrder(params: {
  paystackReference: string;
  channel?: string;
}): Promise<{ order: IOrder | null; alreadyProcessed: boolean; oversold?: boolean }> {
  const claimed = await Order.findOneAndUpdate(
    {
      "payment.paystackReference": params.paystackReference,
      inventoryDecremented: false,
      oversoldRefundRequired: { $ne: true },
    },
    {
      $set: {
        "payment.status": "Paid",
        "payment.channel": params.channel || "paystack",
        "payment.paidAt": new Date(),
        inventoryDecremented: true,
      },
    },
    { new: true }
  );

  if (!claimed) {
    const existing = await Order.findOne({
      "payment.paystackReference": params.paystackReference,
    });
    return {
      order: existing,
      alreadyProcessed: true,
      oversold: Boolean(existing?.oversoldRefundRequired),
    };
  }

  // Atomic per-variant/size stock decrement with strict modifiedCount verification
  const decremented: Array<{
    productId: Types.ObjectId;
    color: string;
    size: string;
    quantity: number;
  }> = [];
  let oversoldItemLabel = "";

  const rollbackDecremented = async () => {
    for (const prev of decremented) {
      try {
        await Product.updateOne(
          {
            _id: prev.productId,
            "variants.colorName": prev.color,
          },
          {
            $inc: {
              "variants.$[v].sizes.$[s].stock": prev.quantity,
            },
          },
          {
            arrayFilters: [
              { "v.colorName": prev.color },
              { "s.size": prev.size },
            ],
          }
        );
      } catch (rollbackError) {
        console.error(
          `[SLIDESOL Inventory Rollback Error] order=${claimed.orderNumber} item=${prev.color}/${prev.size}`,
          rollbackError
        );
      }
    }
  };

  try {
    for (const item of claimed.items) {
      // Resolve exact stored variant.colorName and size case-insensitively before building arrayFilters
      const productDoc = (await Product.findById(item.productId)
        .select("variants.colorName variants.sizes.size")
        .lean()) as {
        variants?: Array<{
          colorName: string;
          sizes?: Array<{ size: string }>;
        }>;
      } | null;

      const matchedVariant = productDoc?.variants?.find(
        (v) =>
          typeof v.colorName === "string" &&
          v.colorName.trim().toLowerCase() === item.color.trim().toLowerCase()
      );
      const matchedSize = matchedVariant?.sizes?.find(
        (s) =>
          typeof s.size === "string" &&
          s.size.trim().toLowerCase() === item.size.trim().toLowerCase()
      );

      if (!matchedVariant || !matchedSize) {
        oversoldItemLabel = `${item.productCode} (${item.color} · EU ${item.size})`;
        break;
      }

      const exactColorName = matchedVariant.colorName;
      const exactSize = matchedSize.size;
      const result = await Product.updateOne(
        {
          _id: item.productId,
          variants: {
            $elemMatch: {
              colorName: exactColorName,
              sizes: {
                $elemMatch: {
                  size: exactSize,
                  stock: { $gte: item.quantity },
                },
              },
            },
          },
        },
        {
          $inc: {
            "variants.$[v].sizes.$[s].stock": -item.quantity,
          },
        },
        {
          arrayFilters: [
            { "v.colorName": exactColorName },
            { "s.size": exactSize, "s.stock": { $gte: item.quantity } },
          ],
        }
      );

      if (result.modifiedCount !== 1) {
        oversoldItemLabel = `${item.productCode} (${item.color} · EU ${item.size})`;
        break;
      }

      decremented.push({
        productId: item.productId,
        color: exactColorName,
        size: exactSize,
        quantity: item.quantity,
      });
    }
  } catch (decrementError) {
    console.error(
      `[SLIDESOL Inventory Decrement Error] order=${claimed.orderNumber} rolling back ${decremented.length} item(s)`,
      decrementError
    );
    await rollbackDecremented();
    claimed.inventoryDecremented = false;
    claimed.payment.status = "Pending";
    claimed.payment.paidAt = undefined;
    try {
      await claimed.save();
    } catch (resetError) {
      console.error(
        `[SLIDESOL Order Reset Error] order=${claimed.orderNumber}`,
        resetError
      );
    }
    throw decrementError;
  }

  if (oversoldItemLabel) {
    // Roll back every previously decremented item in this order
    await rollbackDecremented();

    claimed.inventoryDecremented = false;
    claimed.oversoldRefundRequired = true;
    claimed.trackingTimeline = claimed.trackingTimeline.map((entry) => {
      const plain = toPlainTrackingEntry(entry);
      if (plain.stage === "Payment Confirmed") {
        return {
          ...plain,
          completed: false,
          timestamp: new Date(),
          note: "Payment received, but stock was exhausted mid-checkout. Flagged for priority refund review.",
        };
      }
      return plain;
    });

    console.error(
      `[SLIDESOL OVERSELL ALERT] order=${claimed.orderNumber} item=${oversoldItemLabel} flagged oversoldRefundRequired=true`
    );

    await claimed.save();
    return { order: claimed, alreadyProcessed: false, oversold: true };
  }

  // Increment discount code usage atomically with usage-limit cap
  if (claimed.pricing.discountCode) {
    await DiscountCode.updateOne(
      {
        code: claimed.pricing.discountCode.toUpperCase(),
        $or: [
          { usageLimit: 0 },
          { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
        ],
      },
      { $inc: { usedCount: 1 } }
    );
  }

  // Mark "Payment Confirmed" completed on the 10-stage timeline
  const timeline = claimed.trackingTimeline.map((entry) => {
    const plain = toPlainTrackingEntry(entry);
    if (plain.stage === "Order Confirmed" || plain.stage === "Payment Confirmed") {
      return {
        ...plain,
        completed: true,
        timestamp:
          plain.stage === "Payment Confirmed" ? new Date() : plain.timestamp,
        note:
          plain.stage === "Payment Confirmed"
            ? `Confirmed via Paystack (${params.channel || "GHS"}).`
            : plain.note,
      };
    }
    return plain;
  });

  // Save finalized order state before dispatching external notifications
  claimed.trackingTimeline = timeline;
  await claimed.save();

  // Invalidate cached storefront catalog after inventory decrements
  try {
    revalidateTag("catalog");
    for (const item of claimed.items) {
      if (item.slug) {
        revalidateTag(`product:${item.slug.trim().toLowerCase()}`);
      }
    }
  } catch {
    // Safe no-op when invoked outside a Next.js request context
  }

  const orderId = claimed._id;
  const notificationPayload = {
    orderNumber: claimed.orderNumber,
    customerName: claimed.customer.fullName,
    email: claimed.customer.email,
    phone: claimed.customer.phone,
    country: claimed.shippingAddress?.country,
    stage: "Payment Confirmed" as const,
    courier: claimed.courier,
    deliveryMethod: claimed.deliveryMethod,
    pickupStore: claimed.pickupStore,
    trackingNumber: claimed.trackingNumber,
    note:
      claimed.deliveryMethod === "pickup"
        ? "Your order is being prepared for in-store pickup."
        : "Your order is now queued for quality check and dispatch.",
  };

  const runNotificationDispatch = async () => {
    try {
      const logs = await dispatchOrderStageNotifications(notificationPayload);
      if (logs.length > 0) {
        await Order.updateOne(
          { _id: orderId },
          { $push: { notifications: { $each: logs } } }
        );
      }
    } catch (notifyError) {
      console.error(
        `[SLIDESOL Notification Dispatch Error] order=${notificationPayload.orderNumber}`,
        notifyError
      );
    }
  };

  try {
    after(runNotificationDispatch);
  } catch {
    // Fallback when invoked outside a Next.js request context (e.g. CLI scripts or tests)
    await runNotificationDispatch();
  }

  return { order: claimed, alreadyProcessed: false, oversold: false };
}

export function buildInitialTimeline(courier: "Speedaf" | "DHL") {
  const now = new Date();
  return TRACKING_STAGES.map((stage) => ({
    stage,
    note:
      stage === "Order Confirmed"
        ? `Order placed for ${courier} fulfillment.`
        : "",
    timestamp: now,
    completed: stage === "Order Confirmed",
  }));
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `SLD-${year}-${rand}`;
}
