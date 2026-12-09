"use client";

import React, { Suspense, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  Check,
  AlertTriangle,
  Truck,
  Globe,
  Store,
  Clock,
  MessageCircle,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { formatGHS } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";
import { SITE_CONFIG } from "@/lib/site-config";

const TRACK_HANDOFF_KEY = "slidesol_track_handoff";

interface TimelineStep {
  stage: string;
  note: string;
  timestamp: string;
  completed: boolean;
}

interface TrackedOrder {
  orderNumber: string;
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  courier: "Speedaf" | "DHL";
  trackingNumber: string;
  estimatedDelivery: string;
  trackingTimeline: TimelineStep[];
  shippingAddress: { country: string; region?: string; city: string };
  items: {
    productCode: string;
    name: string;
    image: string;
    color: string;
    size: string;
    quantity: number;
    unitPriceGHS: number;
  }[];
  pricing: { totalGHS: number; shippingFeeGHS: number };
  payment: { status: string; channel: string };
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

function TrackOrderContent() {
  const sp = useSearchParams();
  const initialOrderNumber = sp.get("orderNumber") || "";
  const initialContact = sp.get("contact") || "";
  const { isSignedIn } = useStore();

  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [contact, setContact] = useState(initialContact);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  const performLookup = useCallback(
    async (ord: string, ctc: string, allowSessionOnly: boolean) => {
      const cleanOrd = ord.trim();
      const cleanCtc = ctc.trim();
      if (!cleanOrd || (!cleanCtc && !allowSessionOnly)) return;
      setLoading(true);
      setError("");
      const { ok, data, error: fetchError } = await safeFetchJson<{
        order?: TrackedOrder;
        error?: string;
      }>("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: cleanOrd, contact: cleanCtc }),
      });
      if (!ok || !data?.order) {
        setOrder(null);
        setError(
          data?.error || fetchError || "Unable to find tracking details."
        );
      } else {
        setOrder(data.order);
      }
      setLoading(false);
    },
    []
  );

  useEffect(() => {
    let targetOrder = initialOrderNumber;
    let targetContact = initialContact;

    try {
      const raw = sessionStorage.getItem(TRACK_HANDOFF_KEY);
      if (raw) {
        sessionStorage.removeItem(TRACK_HANDOFF_KEY);
        const parsed = JSON.parse(raw) as {
          orderNumber?: string;
          contact?: string;
        };
        if (
          parsed.orderNumber &&
          (!targetOrder || targetOrder === parsed.orderNumber)
        ) {
          targetOrder = parsed.orderNumber;
          setOrderNumber(parsed.orderNumber);
        }
        if (parsed.contact && !targetContact) {
          targetContact = parsed.contact;
          setContact(parsed.contact);
        }
      }
    } catch {
      // ignore storage errors
    }

    if (targetOrder && (targetContact || isSignedIn)) {
      performLookup(targetOrder, targetContact, isSignedIn);
    }
  }, [initialOrderNumber, initialContact, isSignedIn, performLookup]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    performLookup(orderNumber, contact, isSignedIn);
  }

  const isPickup = order?.deliveryMethod === "pickup";
  const isGhanaDomestic =
    Boolean(order) &&
    !isPickup &&
    (order?.shippingAddress?.country?.trim().toLowerCase() === "ghana" ||
      order?.courier === "Speedaf");
  const pickupHiddenStages = new Set([
    "Shipped",
    "In Transit",
    "Out for Delivery",
  ]);
  const visibleTimeline = order
    ? order.trackingTimeline.filter((step) => {
        if (step.stage === "Delivery Exception" && !step.completed)
          return false;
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
      })
    : [];
  const totalMilestones = visibleTimeline.filter(
    (s) => s.stage !== "Delivery Exception"
  ).length;
  const completedMilestones = visibleTimeline.filter(
    (s) => s.completed && s.stage !== "Delivery Exception"
  ).length;
  const latestStage = order
    ? order.trackingTimeline.find(
        (s) => s.stage === "Delivered" && s.completed
      )
      ? "Delivered"
      : [...order.trackingTimeline].reverse().find((s) => s.completed)?.stage ||
        "Order Confirmed"
    : "";

  return (
    <div className="mx-auto max-w-[1120px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="border-b border-hairline pb-6 sm:pb-8">
        <p className="text-xs font-medium text-ink-muted">Order tracking</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Track your order
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-secondary">
          Enter your order number (e.g.{" "}
          <span className="tabular-nums text-espresso">SLD-2026-XXXXXX</span>) and
          checkout email or phone to see live delivery updates.
        </p>
      </div>

      {/* Lookup Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 sm:mt-8 grid grid-cols-1 gap-4 border border-hairline bg-studio p-5 sm:p-6 md:grid-cols-12 md:items-end"
      >
        <div className="md:col-span-4">
          <label
            htmlFor="track-order-number"
            className="mb-1.5 block text-xs font-medium text-ink-muted"
          >
            Order number
          </label>
          <input
            id="track-order-number"
            type="text"
            required
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="SLD-2026-XXXXXX"
            className="h-11 w-full border border-hairline bg-alabaster px-3.5 text-base sm:text-sm uppercase text-espresso tabular-nums focus:border-espresso focus:outline-none"
          />
        </div>

        <div className="md:col-span-5">
          <label
            htmlFor="track-contact"
            className="mb-1.5 block text-xs font-medium text-ink-muted"
          >
            {isSignedIn
              ? "Email or phone (optional for your orders)"
              : "Email or phone"}
          </label>
          <input
            id="track-contact"
            type="text"
            required={!isSignedIn}
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder={
              isSignedIn
                ? "Optional for your signed-in orders"
                : "you@example.com or +233..."
            }
            className="h-11 w-full border border-hairline bg-alabaster px-3.5 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
          />
        </div>

        <div className="flex items-end md:col-span-3">
          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full bg-espresso text-sm font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? "Locating..." : "Track order"}
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-6 border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* Visual Timeline */}
      {order && (
        <div className="mt-8 sm:mt-10 space-y-6">
          {order.oversoldRefundRequired && (
            <div
              role="alert"
              className="flex items-start gap-3 border border-red-300 bg-red-50 px-4 py-3.5 text-xs text-red-900"
            >
              <AlertTriangle
                size={16}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0 text-red-700"
              />
              <div>
                <p className="font-medium">
                  Payment received — inventory review required
                </p>
                <p className="mt-0.5 text-red-800">
                  One or more sizes sold out during checkout. Client Services
                  will contact you to issue a priority refund or arrange an
                  alternative size.
                </p>
              </div>
            </div>
          )}

          {order.payment.status !== "Paid" && (
            <div
              role="status"
              className="flex items-start gap-3 border border-coffee/50 bg-beige/55 px-4 py-3.5 text-xs text-espresso"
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
                    ? "Payment was not completed. Try checkout again or message us if you were charged."
                    : isPickup
                      ? "Waiting for Paystack payment. We will prepare your pair for pickup once confirmed."
                      : "Waiting for Paystack payment. We will pack your pair once confirmed."}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left: Fulfillment timeline */}
            <div className="min-w-0 lg:col-span-7 border border-hairline bg-studio p-5 sm:p-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-hairline pb-5">
                <div className="min-w-0">
                  <p className="text-xs font-medium tracking-wider text-ink-muted uppercase tabular-nums break-all">
                    {order.orderNumber}
                  </p>
                  <p className="mt-1 font-serif text-xl sm:text-2xl text-espresso">
                    Order updates
                  </p>
                  <p className="mt-1 text-xs font-medium text-coffee tabular-nums">
                    {completedMilestones} of {totalMilestones} steps complete ·{" "}
                    {latestStage}
                  </p>
                </div>
                <div className="text-left sm:text-right text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-espresso">
                    {isPickup ? (
                      <Store
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-coffee"
                      />
                    ) : order.courier === "Speedaf" ? (
                      <Truck
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-coffee"
                      />
                    ) : (
                      <Globe
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-coffee"
                      />
                    )}
                    <span>{isPickup ? "In-store pickup" : order.courier}</span>
                  </span>
                  <p className="mt-0.5 text-ink-muted tabular-nums break-all">
                    {isPickup
                      ? order.pickupStore || order.shippingAddress.city
                      : order.trackingNumber ||
                        "Tracking number pending dispatch"}
                  </p>
                </div>
              </div>

              <ol className="mt-6 sm:mt-8 space-y-6">
                {visibleTimeline.map((step, index) => {
                  const isException = step.stage === "Delivery Exception";
                  return (
                    <li
                      key={step.stage}
                      className="relative flex gap-3.5 sm:gap-4"
                    >
                      {index < visibleTimeline.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-[13px] top-7 h-full border-l ${
                            step.completed
                              ? "border-coffee"
                              : "border-hairline"
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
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
                            className="h-1.5 w-1.5 bg-hairline"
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
            </div>

            {/* Right: Shipment / Pickup Details & Items */}
            <div className="min-w-0 space-y-6 lg:col-span-5">
              <div className="border border-hairline bg-studio p-5 sm:p-6 space-y-4">
                <h2 className="border-b border-hairline pb-3 text-sm font-medium text-espresso">
                  {isPickup ? "Pickup details" : "Shipment details"}
                </h2>
                <dl className="space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-ink-muted">
                      {isPickup ? "Method" : "Courier"}
                    </dt>
                    <dd className="font-medium text-espresso text-right">
                      {isPickup ? "In-store pickup" : order.courier}
                    </dd>
                  </div>

                  {isPickup ? (
                    <>
                      <div className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-ink-muted">
                          Pickup boutique
                        </dt>
                        <dd className="text-espresso text-right break-words">
                          {order.pickupStore || order.shippingAddress.city}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-ink-muted">
                          Collection reference
                        </dt>
                        <dd className="font-medium text-espresso uppercase tabular-nums text-right break-all">
                          {order.orderNumber}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-ink-muted">
                          Tracking number
                        </dt>
                        <dd className="font-medium text-espresso tabular-nums text-right break-all">
                          {order.trackingNumber || "Added once packed"}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-4">
                        <dt className="shrink-0 text-ink-muted">Destination</dt>
                        <dd className="text-espresso text-right break-words">
                          {order.shippingAddress.city}
                          {order.shippingAddress.region
                            ? `, ${order.shippingAddress.region}`
                            : ""}
                          , {order.shippingAddress.country}
                        </dd>
                      </div>
                    </>
                  )}

                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-ink-muted">
                      {isPickup ? "Ready in" : "Estimated delivery"}
                    </dt>
                    <dd className="text-espresso text-right tabular-nums">
                      {order.estimatedDelivery}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-ink-muted">Payment status</dt>
                    <dd
                      className={`font-medium text-right ${
                        order.payment.status === "Paid"
                          ? "text-coffee"
                          : order.payment.status === "Failed"
                            ? "text-red-700"
                            : "text-espresso"
                      }`}
                    >
                      {order.payment.status}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="border border-hairline bg-studio p-5 sm:p-6">
                <h2 className="border-b border-hairline pb-3 text-sm font-medium text-espresso">
                  {isPickup ? "Items for pickup" : "Items in shipment"}
                </h2>
                <div className="divide-y divide-hairline">
                  {order.items.map((item) => (
                    <div
                      key={`${item.productCode}-${item.color}-${item.size}`}
                      className="flex gap-3 py-3.5"
                    >
                      <div className="relative h-16 w-12 shrink-0 border border-hairline bg-studio">
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-medium text-ink-muted uppercase tabular-nums">
                          {item.productCode}
                        </p>
                        <p className="text-xs font-medium text-espresso truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-ink-secondary tabular-nums">
                          {item.color} · EU {item.size} · Qty {item.quantity}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-xs font-medium text-espresso tabular-nums">
                        {formatGHS(item.unitPriceGHS * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex justify-between border-t border-hairline pt-3 text-sm font-medium text-espresso tabular-nums">
                  <span>Order total</span>
                  <span>{formatGHS(order.pricing.totalGHS)}</span>
                </div>
              </div>

              <div className="border border-hairline bg-beige/40 p-5 text-xs text-ink-secondary">
                <p className="font-medium text-espresso">Need help?</p>
                <p className="mt-1.5 leading-relaxed">
                  View your full receipt in My SLIDESOL or message our team for
                  delivery help.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex h-11 items-center justify-center bg-espresso px-4 text-xs font-medium text-alabaster transition-colors duration-150 hover:bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    View full receipt
                  </Link>
                  <Link
                    href="/client-services"
                    className="inline-flex h-11 items-center justify-center border border-espresso bg-alabaster px-4 text-xs font-medium text-espresso transition-colors duration-150 hover:bg-beige focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    Contact Client Services
                  </Link>
                </div>
                <a
                  href={`https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
                    `Hello SLIDESOL Client Services, I need help with order ${order.orderNumber}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 border-t border-hairline pt-3 text-xs font-medium text-ink-secondary hover:text-espresso transition-colors duration-150"
                >
                  <MessageCircle size={16} strokeWidth={1.5} />
                  <span>Ask about this order on WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1120px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10 text-sm text-ink-secondary">
          Loading tracking view...
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
