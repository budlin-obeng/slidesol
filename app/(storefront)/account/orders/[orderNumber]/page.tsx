"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  AlertTriangle,
  Truck,
  Globe,
  Store,
  Printer,
  RotateCcw,
  MessageCircle,
  Clock,
  Lock,
  AlertCircle,
} from "lucide-react";
import { formatGHS } from "@/lib/currency";
import { SITE_CONFIG } from "@/lib/site-config";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";

interface OrderTimelineEntry {
  stage: string;
  note: string;
  timestamp: string;
  completed: boolean;
}

interface OrderItemDetail {
  productCode: string;
  name: string;
  slug?: string;
  image: string;
  color: string;
  size: string;
  quantity: number;
  unitPriceGHS: number;
}

interface OrderDetail {
  orderNumber: string;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    whatsapp?: string;
  };
  shippingAddress: {
    country: string;
    region?: string;
    city: string;
    landmarkOrGps?: string;
    streetAddress?: string;
    postalCode?: string;
  };
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  courier: "Speedaf" | "DHL" | string;
  trackingNumber: string;
  estimatedDelivery: string;
  trackingTimeline: OrderTimelineEntry[];
  items: OrderItemDetail[];
  pricing: {
    subtotalGHS: number;
    discountGHS: number;
    discountCode?: string;
    shippingFeeGHS: number;
    totalGHS: number;
  };
  payment: {
    status: "Pending" | "Paid" | "Failed";
    paystackReference: string;
    channel: string;
    paidAt?: string;
  };
  oversoldRefundRequired?: boolean;
  createdAt: string;
}

function formatDateTime(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChannel(channel?: string) {
  if (!channel) return "Paystack";
  const map: Record<string, string> = {
    mobile_money: "Mobile Money",
    card: "Card",
    bank: "Bank transfer",
    bank_transfer: "Bank transfer",
    admin_confirmed: "Confirmed by Client Services",
  };
  return map[channel.toLowerCase()] || channel.replace(/_/g, " ");
}

export default function CustomerOrderDetailPage() {
  const params = useParams<{ orderNumber: string }>();
  const rawOrderNumber = params?.orderNumber
    ? decodeURIComponent(String(params.orderNumber))
    : "";

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusCode, setStatusCode] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const clerkConfigured = isClerkConfiguredClient();

  useEffect(() => {
    if (!rawOrderNumber) {
      setLoading(false);
      setStatusCode(404);
      setErrorMessage("Order number is missing.");
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setStatusCode(null);
    setErrorMessage("");

    fetch(`/api/orders/${encodeURIComponent(rawOrderNumber)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
      })
      .then(({ ok, status, data }) => {
        if (!ok || !data?.order) {
          setOrder(null);
          setStatusCode(status);
          setErrorMessage(data?.error || "Unable to load order details.");
        } else {
          setOrder(data.order);
          setStatusCode(200);
        }
      })
      .catch((err) => {
        if (err?.name === "AbortError") return;
        setOrder(null);
        setStatusCode(500);
        setErrorMessage("Unable to connect to order service.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [rawOrderNumber, reloadTick]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1160px] px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24 lg:px-10">
        <p className="text-sm text-ink-secondary">Loading order details...</p>
      </div>
    );
  }

  if (statusCode === 401) {
    const signInHref = clerkConfigured
      ? `/sign-in?redirect_url=${encodeURIComponent(`/account/orders/${rawOrderNumber}`)}`
      : "/account";

    return (
      <div className="mx-auto max-w-xl px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
        <div className="border border-hairline bg-studio p-6 sm:p-10">
          <div className="flex items-center gap-2 text-coffee">
            <Lock size={16} strokeWidth={1.5} />
            <span className="text-xs font-medium">Sign in required</span>
          </div>
          <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-light text-espresso">
            Sign in to view this order
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary break-words">
            Sign in to see the full receipt and delivery address for{" "}
            <span className="font-medium uppercase text-espresso tabular-nums break-all">
              {rawOrderNumber}
            </span>
            .
          </p>
          <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:flex-wrap">
            <Link
              href={signInHref}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Sign in
            </Link>
            <Link
              href="/account"
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Go to My SLIDESOL
            </Link>
            <Link
              href={`/track?orderNumber=${encodeURIComponent(rawOrderNumber)}`}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-5 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Track order as guest
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (statusCode === 403 || statusCode === 404 || !order) {
    const isForbidden = statusCode === 403;
    return (
      <div className="mx-auto max-w-xl px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
        <div
          role="alert"
          className="border border-hairline bg-studio p-6 sm:p-10"
        >
          <div className="flex items-center gap-2 text-ink-muted">
            <AlertCircle size={16} strokeWidth={1.5} />
            <span className="text-xs font-medium">
              {isForbidden ? "Access restricted" : "Order not found"}
            </span>
          </div>
          <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-light text-espresso">
            {isForbidden
              ? "This order belongs to another account"
              : "We could not locate this order"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
            {errorMessage ||
              "Verify the order number from your confirmation receipt or return to My SLIDESOL."}
          </p>
          <div className="mt-6 flex flex-col gap-3 border-t border-hairline pt-6 sm:flex-row sm:flex-wrap">
            <Link
              href="/account?tab=orders"
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Back to my orders
            </Link>
            {statusCode && statusCode >= 500 && (
              <button
                type="button"
                onClick={() => setReloadTick((n) => n + 1)}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Try again
              </button>
            )}
            <Link
              href="/collections/all"
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-5 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Browse slippers
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isPickup = order.deliveryMethod === "pickup";
  const isGhanaDomestic =
    !isPickup &&
    (order.shippingAddress?.country?.trim().toLowerCase() === "ghana" ||
      order.courier === "Speedaf");
  const deliveryDisplay = isPickup
    ? "In-store pickup"
    : order.courier === "DHL"
      ? "DHL Express"
      : "Speedaf delivery";

  const whatsappUrl = `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
    `Hello SLIDESOL Client Services, I need assistance with order ${order.orderNumber}.`
  )}`;

  const deliveredEntry = order.trackingTimeline.find(
    (s) => s.stage === "Delivered" && s.completed
  );
  const latestStage = deliveredEntry
    ? "Delivered"
    : [...order.trackingTimeline].reverse().find((s) => s.completed)?.stage ||
      "Order Confirmed";

  const pickupHiddenStages = new Set([
    "Shipped",
    "In Transit",
    "Out for Delivery",
  ]);
  const visibleTimeline = order.trackingTimeline.filter((step) => {
    if (step.stage === "Delivery Exception" && !step.completed) return false;
    if (
      step.stage === "Customs Processing" &&
      (isPickup || isGhanaDomestic) &&
      !step.completed
    ) {
      return false;
    }
    if (isPickup && pickupHiddenStages.has(step.stage) && !step.completed) {
      return false;
    }
    return true;
  });

  const totalMilestones = visibleTimeline.filter(
    (s) => s.stage !== "Delivery Exception"
  ).length;
  const completedMilestones = visibleTimeline.filter(
    (s) => s.completed && s.stage !== "Delivery Exception"
  ).length;

  const subtotalGHS =
    typeof order.pricing.subtotalGHS === "number"
      ? order.pricing.subtotalGHS
      : order.items.reduce(
          (sum, item) => sum + item.unitPriceGHS * item.quantity,
          0
        );

  return (
    <div className="mx-auto max-w-[1160px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10 print:max-w-none print:px-0 print:pt-0 print:pb-0">
      {/* Print-only SLIDESOL Receipt Header */}
      <div className="hidden print:flex items-end justify-between border-b border-espresso pb-4 mb-6">
        <div>
          <p className="font-serif text-2xl font-normal tracking-[0.2em] uppercase text-espresso">
            SLIDESOL
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Official order receipt · {SITE_CONFIG.contact.email}
          </p>
        </div>
        <div className="text-right text-xs text-ink-secondary tabular-nums">
          <p className="font-medium uppercase text-espresso">
            {order.orderNumber}
          </p>
          <p className="mt-0.5">{formatDateTime(order.createdAt)}</p>
        </div>
      </div>

      {/* Back navigation */}
      <div className="mb-6 print:hidden">
        <Link
          href="/account?tab=orders"
          className="inline-flex h-11 items-center gap-2 text-xs font-medium text-ink-secondary hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
        >
          <ArrowLeft size={16} strokeWidth={1.5} />
          <span>Back to my orders</span>
        </Link>
      </div>

      {/* Order Header */}
      <div className="flex flex-col gap-5 border-b border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-[0.12em] text-ink-muted uppercase tabular-nums break-all">
            {order.orderNumber}
          </p>
          <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-espresso">
            Order receipt &amp; tracking
          </h1>
          <p className="mt-2 text-xs text-ink-secondary tabular-nums">
            Placed on {formatDateTime(order.createdAt)} · Current stage:{" "}
            {latestStage}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-11 items-center gap-2 border border-espresso bg-studio px-4 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            <Printer size={16} strokeWidth={1.5} />
            <span>Print receipt</span>
          </button>
          <Link
            href={`/account?tab=returns&order=${encodeURIComponent(order.orderNumber)}`}
            className="inline-flex h-11 items-center gap-2 border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            <RotateCcw size={16} strokeWidth={1.5} />
            <span>Request return or exchange</span>
          </Link>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 bg-espresso px-4 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            <MessageCircle size={16} strokeWidth={1.5} />
            <span>WhatsApp help</span>
          </a>
        </div>
      </div>

      {/* Oversold Priority Refund Review Banner */}
      {order.oversoldRefundRequired && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 border border-red-300 bg-red-50 px-4 py-4 text-xs text-red-900 [print-color-adjust:exact] print:break-inside-avoid"
        >
          <AlertTriangle
            size={18}
            strokeWidth={1.5}
            className="mt-0.5 shrink-0 text-red-700"
          />
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-red-900">
              Payment received — stock review needed
            </p>
            <p className="leading-relaxed text-red-800">
              A size in this order sold out during checkout. Our team has been
              alerted and will reach out to refund you or arrange another size.
            </p>
            <p className="print:hidden">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-red-900 underline underline-offset-4 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Message Client Services on WhatsApp
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Unpaid Banner */}
      {order.payment.status !== "Paid" && (
        <div
          role="status"
          className="mt-6 flex items-start gap-3 border border-coffee/50 bg-beige/55 px-4 py-3.5 text-xs text-espresso [print-color-adjust:exact] print:break-inside-avoid"
        >
          <Clock
            size={16}
            strokeWidth={1.5}
            className="mt-0.5 shrink-0 text-coffee"
          />
          <div>
            <p className="font-medium">
              Payment status: {order.payment.status}
            </p>
            <p className="mt-0.5 text-ink-secondary">
              {order.payment.status === "Failed"
                ? "Payment did not go through. Message us on WhatsApp if you need help."
                : "Waiting for Paystack confirmation. We will pack your order once payment clears."}
            </p>
          </div>
        </div>
      )}

      {/* Key Summary Strip */}
      <div className="mt-6 grid grid-cols-1 border-t border-l border-hairline sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:break-inside-avoid [print-color-adjust:exact]">
        <div className="border-r border-b border-hairline bg-studio p-4 sm:p-5">
          <p className="text-[11px] font-medium text-ink-muted">
            Payment status
          </p>
          <p
            className={`mt-1.5 text-sm font-medium ${
              order.payment.status === "Paid"
                ? "text-coffee"
                : order.payment.status === "Failed"
                  ? "text-red-700"
                  : "text-espresso"
            }`}
          >
            {order.payment.status}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {formatChannel(order.payment.channel)}
          </p>
        </div>

        <div className="border-r border-b border-hairline bg-studio p-4 sm:p-5">
          <p className="text-[11px] font-medium text-ink-muted">
            Delivery method
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-espresso">
            {isPickup ? (
              <Store
                size={16}
                strokeWidth={1.5}
                className="shrink-0 text-coffee"
              />
            ) : order.courier === "DHL" ? (
              <Globe
                size={16}
                strokeWidth={1.5}
                className="shrink-0 text-coffee"
              />
            ) : (
              <Truck
                size={16}
                strokeWidth={1.5}
                className="shrink-0 text-coffee"
              />
            )}
            <span>{deliveryDisplay}</span>
          </p>
          <p className="mt-0.5 break-words text-xs text-ink-secondary">
            {isPickup
              ? order.pickupStore || order.shippingAddress.city
              : `${order.shippingAddress.city}, ${order.shippingAddress.country}`}
          </p>
        </div>

        <div className="border-r border-b border-hairline bg-studio p-4 sm:p-5">
          <p className="text-[11px] font-medium text-ink-muted">
            {isPickup ? "Collection reference" : "Tracking number"}
          </p>
          <p className="mt-1.5 break-all text-sm font-medium text-espresso uppercase tabular-nums">
            {isPickup
              ? order.orderNumber
              : order.trackingNumber || "Assigned upon packing"}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {isPickup
              ? "Present at boutique desk"
              : `${order.courier} waybill`}
          </p>
        </div>

        <div className="border-r border-b border-hairline bg-studio p-4 sm:p-5">
          <p className="text-[11px] font-medium text-ink-muted">
            {isPickup ? "Pickup readiness" : "Estimated delivery"}
          </p>
          <p className="mt-1.5 text-sm font-medium text-espresso tabular-nums">
            {order.estimatedDelivery}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
            Total {formatGHS(order.pricing.totalGHS)}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10 print:gap-6">
        {/* Left Column: Ordered Slippers + 10-Stage Timeline */}
        <div className="min-w-0 space-y-8 lg:col-span-7 print:space-y-6">
          {/* Ordered Slippers */}
          <section className="border border-hairline bg-studio p-5 sm:p-6 print:break-inside-avoid">
            <div className="flex items-center justify-between border-b border-hairline pb-3.5">
              <h2 className="font-serif text-xl font-normal text-espresso">
                Ordered slippers
              </h2>
              <span className="text-xs text-ink-muted tabular-nums">
                {order.items.reduce((sum, item) => sum + item.quantity, 0)}{" "}
                {order.items.reduce((sum, item) => sum + item.quantity, 0) === 1
                  ? "pair"
                  : "pairs"}
              </span>
            </div>

            <div className="divide-y divide-hairline">
              {order.items.map((item) => {
                const lineTotal = item.unitPriceGHS * item.quantity;
                return (
                  <div
                    key={`${item.productCode}-${item.color}-${item.size}`}
                    className="flex gap-4 py-4 print:break-inside-avoid"
                  >
                    <div className="relative h-20 w-[60px] shrink-0 overflow-hidden border border-hairline bg-studio">
                      <Image
                        src={item.image}
                        alt={`${item.name} in ${item.color}`}
                        fill
                        sizes="60px"
                        className="object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium tracking-[0.08em] text-ink-muted uppercase tabular-nums">
                            {item.productCode}
                          </p>
                          {item.slug ? (
                            <Link
                              href={`/product/${item.slug}`}
                              className="mt-0.5 block truncate text-sm font-medium text-espresso hover:text-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                            >
                              {item.name}
                            </Link>
                          ) : (
                            <p className="mt-0.5 truncate text-sm font-medium text-espresso">
                              {item.name}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 whitespace-nowrap text-sm font-medium text-espresso tabular-nums">
                          {formatGHS(lineTotal)}
                        </p>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary tabular-nums">
                        <span>{item.color}</span>
                        <span>EU {item.size}</span>
                        <span>Qty {item.quantity}</span>
                        <span className="text-ink-muted">
                          {formatGHS(item.unitPriceGHS)} each
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Visual Tracking Timeline */}
          <section className="border border-hairline bg-studio p-5 sm:p-7 [print-color-adjust:exact]">
            <div className="flex flex-col gap-2 border-b border-hairline pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-espresso">
                  Fulfillment timeline
                </h2>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Live updates from confirmation to{" "}
                  {isPickup ? "pickup" : "delivery"}
                </p>
              </div>
              <span className="text-xs font-medium text-coffee tabular-nums">
                {completedMilestones} of {totalMilestones} milestones completed
              </span>
            </div>

            <ol className="mt-6 space-y-6">
              {visibleTimeline.map((step, index) => {
                const isException = step.stage === "Delivery Exception";
                return (
                  <li
                    key={step.stage}
                    className="relative flex gap-4 print:break-inside-avoid"
                  >
                    {index < visibleTimeline.length - 1 && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-[13px] top-7 h-full border-l [print-color-adjust:exact] ${
                          step.completed ? "border-coffee" : "border-hairline"
                        }`}
                      />
                    )}
                    <div
                      className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border [print-color-adjust:exact] ${
                        isException
                          ? "border-red-700 bg-red-700 text-alabaster"
                          : step.completed
                            ? "border-coffee bg-coffee text-alabaster"
                            : "border-hairline bg-studio text-ink-muted"
                      }`}
                    >
                      {isException ? (
                        <AlertTriangle size={16} strokeWidth={1.5} />
                      ) : step.completed ? (
                        <Check size={16} strokeWidth={1.5} />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 bg-hairline [print-color-adjust:exact]"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 pb-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p
                          className={`text-sm ${
                            step.completed
                              ? "font-medium text-espresso"
                              : "text-ink-muted"
                          }`}
                        >
                          {step.stage}
                        </p>
                        {step.completed && (
                          <span className="text-xs text-ink-muted tabular-nums">
                            {formatDateTime(step.timestamp)}
                          </span>
                        )}
                      </div>
                      {step.note && (
                        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                          {step.note}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        {/* Right Column: Receipt Pricing Breakdown + Shipping/Pickup Address */}
        <aside className="min-w-0 space-y-6 lg:col-span-5">
          {/* Receipt Pricing Breakdown */}
          <section className="border border-hairline bg-studio p-5 sm:p-6 print:break-inside-avoid">
            <h2 className="border-b border-hairline pb-3.5 font-serif text-xl font-normal text-espresso">
              Receipt summary
            </h2>

            <dl className="mt-4 space-y-2.5 text-sm tabular-nums">
              <div className="flex items-center justify-between gap-3 text-ink-secondary">
                <dt>Subtotal</dt>
                <dd>{formatGHS(subtotalGHS)}</dd>
              </div>
              {order.pricing.discountGHS > 0 && (
                <div className="flex items-center justify-between gap-3 text-coffee">
                  <dt>
                    Discount
                    {order.pricing.discountCode
                      ? ` (${order.pricing.discountCode})`
                      : ""}
                  </dt>
                  <dd>−{formatGHS(order.pricing.discountGHS)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 text-ink-secondary">
                <dt>
                  {isPickup ? "In-store pickup" : `Shipping (${order.courier})`}
                </dt>
                <dd>{formatGHS(order.pricing.shippingFeeGHS)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3 text-base font-medium text-espresso">
                <dt>Total (GHS)</dt>
                <dd>{formatGHS(order.pricing.totalGHS)}</dd>
              </div>
            </dl>

            <div className="mt-5 space-y-2 border-t border-hairline pt-4 text-xs text-ink-muted tabular-nums">
              <div className="flex items-start justify-between gap-3">
                <span className="shrink-0">Paystack reference</span>
                <span className="break-all text-right text-espresso">
                  {order.payment.paystackReference}
                </span>
              </div>
              {order.payment.paidAt && (
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0">Payment verified</span>
                  <span className="text-right text-espresso">
                    {formatDateTime(order.payment.paidAt)}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Shipping or Pickup Address */}
          <section className="border border-hairline bg-studio p-5 sm:p-6 space-y-4 print:break-inside-avoid">
            <h2 className="border-b border-hairline pb-3.5 font-serif text-xl font-normal text-espresso">
              {isPickup ? "In-store pickup details" : "Delivery address"}
            </h2>

            <div className="space-y-1 text-xs leading-relaxed text-ink-secondary">
              <p className="text-sm font-medium text-espresso break-words">
                {order.customer.fullName}
              </p>
              <p className="break-all">{order.customer.email}</p>
              <p className="tabular-nums">{order.customer.phone}</p>
              {order.customer.whatsapp &&
                order.customer.whatsapp !== order.customer.phone && (
                  <p className="tabular-nums">
                    WhatsApp: {order.customer.whatsapp}
                  </p>
                )}
            </div>

            <div className="border-t border-hairline pt-4 text-xs leading-relaxed text-ink-secondary">
              {isPickup ? (
                <>
                  <p className="font-medium text-espresso break-words">
                    {order.pickupStore || order.shippingAddress.city}
                  </p>
                  <p className="mt-1">
                    Present your order number (
                    <span className="font-medium uppercase text-espresso tabular-nums break-all">
                      {order.orderNumber}
                    </span>
                    ) at the boutique desk when notified that your slippers are
                    ready.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-espresso break-words">
                    {order.shippingAddress.city}
                    {order.shippingAddress.region
                      ? `, ${order.shippingAddress.region}`
                      : ""}
                    , {order.shippingAddress.country}
                  </p>
                  {order.shippingAddress.landmarkOrGps && (
                    <p className="mt-1 break-words tabular-nums">
                      Landmark / GhanaPost GPS:{" "}
                      {order.shippingAddress.landmarkOrGps}
                    </p>
                  )}
                  {order.shippingAddress.streetAddress && (
                    <p className="mt-1 break-words tabular-nums">
                      {order.shippingAddress.streetAddress}
                      {order.shippingAddress.postalCode
                        ? `, ${order.shippingAddress.postalCode}`
                        : ""}
                    </p>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Printable Leather & Suede Care Card */}
          <section className="border border-hairline bg-white p-6 print:break-inside-avoid">
            <div className="border-b border-hairline pb-3.5">
              <p className="text-[11px] font-medium tracking-[0.08em] text-ink-muted">
                SLIDESOL care
              </p>
              <h2 className="mt-1 font-serif text-xl font-normal text-espresso">
                Leather &amp; suede care card
              </h2>
              <p className="mt-1 text-xs text-ink-muted">
                Prepared for Accra humidity and dry Harmattan dust
              </p>
            </div>

            <ol className="mt-4 space-y-3 text-xs leading-relaxed text-ink-secondary">
              <li className="flex gap-3">
                <span className="shrink-0 font-medium text-coffee tabular-nums">
                  01
                </span>
                <div>
                  <p className="font-medium text-espresso">Brush suede gently</p>
                  <p className="mt-0.5">
                    Use a dry suede or soft crepe brush in one direction to lift
                    Harmattan dust and restore the nap.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 font-medium text-coffee tabular-nums">
                  02
                </span>
                <div>
                  <p className="font-medium text-espresso">Wipe with a damp cloth</p>
                  <p className="mt-0.5">
                    Clean smooth leather uppers and footbeds with a soft, slightly
                    damp cloth after humid days, then let air-dry indoors.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 font-medium text-coffee tabular-nums">
                  03
                </span>
                <div>
                  <p className="font-medium text-espresso">Keep out of noon sun</p>
                  <p className="mt-0.5">
                    Avoid direct midday sunlight, rain, or damp balconies so the
                    leather stays supple and the sole holds its shape.
                  </p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="shrink-0 font-medium text-coffee tabular-nums">
                  04
                </span>
                <div>
                  <p className="font-medium text-espresso">Store in the cotton dust bag</p>
                  <p className="mt-0.5">
                    Rest your slippers inside the SLIDESOL cotton dust bag on a
                    cool, ventilated shelf between wears.
                  </p>
                </div>
              </li>
            </ol>
          </section>

          {/* Client Services Card */}
          <section className="border border-hairline bg-beige/40 p-5 text-xs text-ink-secondary print:hidden">
            <p className="font-medium text-espresso">Client Services</p>
            <p className="mt-1.5 leading-relaxed">
              Need a size exchange or delivery help? Message our team with your
              order number.
            </p>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center font-medium text-espresso underline underline-offset-4 hover:text-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Message on WhatsApp
              </a>
              <Link
                href={`/account?tab=returns&order=${encodeURIComponent(order.orderNumber)}`}
                className="inline-flex min-h-11 items-center font-medium text-espresso underline underline-offset-4 hover:text-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Request return or exchange
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
