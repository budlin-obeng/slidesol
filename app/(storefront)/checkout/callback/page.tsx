"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";
import { formatGHS } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";
import { SITE_CONFIG } from "@/lib/site-config";

const TRACK_HANDOFF_KEY = "slidesol_track_handoff";
const AUTO_POLL_DELAYS_MS = [3000, 5000, 8000] as const;

interface VerifiedOrder {
  orderNumber: string;
  maskedEmail?: string;
  courier?: string;
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  estimatedDelivery?: string;
  oversoldRefundRequired?: boolean;
  pricing?: { totalGHS?: number };
  payment?: { status?: string };
}

function persistTrackHandoff(orderNumber: string) {
  if (!orderNumber) return;
  try {
    const existingRaw = sessionStorage.getItem(TRACK_HANDOFF_KEY);
    let existingContact = "";
    if (existingRaw) {
      const prev = JSON.parse(existingRaw) as {
        orderNumber?: string;
        contact?: string;
      };
      if (
        prev.orderNumber === orderNumber &&
        typeof prev.contact === "string"
      ) {
        existingContact = prev.contact;
      }
    }
    sessionStorage.setItem(
      TRACK_HANDOFF_KEY,
      JSON.stringify({
        orderNumber,
        contact: existingContact,
      })
    );
  } catch {
    // ignore storage errors
  }
}

function CallbackContent() {
  const sp = useSearchParams();
  const reference = sp.get("reference") || sp.get("trxref") || "";
  const { clearBag, isSignedIn } = useStore();
  const clerkConfigured = isClerkConfiguredClient();

  const [state, setState] = useState<
    "verifying" | "verified" | "oversold" | "pending" | "failed"
  >("verifying");
  const [order, setOrder] = useState<VerifiedOrder | null>(null);
  const [error, setError] = useState("");
  const [pendingNote, setPendingNote] = useState("");
  const [pollStatusText, setPollStatusText] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!reference) {
      setState("failed");
      setError("Missing Paystack payment reference.");
      return;
    }

    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let activeController: AbortController | null = null;

    setState("verifying");
    setError("");
    setPendingNote("");
    setPollStatusText("");

    async function verifyOnce(retryIndex: number) {
      if (cancelled) return;
      activeController = new AbortController();

      const { ok, data, error: fetchError } = await safeFetchJson<{
        oversold?: boolean;
        verified?: boolean;
        pending?: boolean;
        order?: VerifiedOrder;
        error?: string;
        message?: string;
      }>(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`, {
        signal: activeController.signal,
      });

      if (cancelled || activeController.signal.aborted) return;

      if (data?.oversold || data?.order?.oversoldRefundRequired) {
        clearBag();
        const oversoldOrder: VerifiedOrder = data.order || {
          orderNumber: reference,
          oversoldRefundRequired: true,
        };
        setOrder(oversoldOrder);
        setState("oversold");
        persistTrackHandoff(oversoldOrder.orderNumber);
        return;
      }

      if (ok && data?.verified) {
        clearBag();
        const verifiedOrder: VerifiedOrder = data.order || {
          orderNumber: reference,
        };
        setOrder(verifiedOrder);
        setState("verified");
        persistTrackHandoff(verifiedOrder.orderNumber);
        return;
      }

      if (data?.pending) {
        if (data.order) setOrder(data.order);
        if (retryIndex < AUTO_POLL_DELAYS_MS.length) {
          const delayMs = AUTO_POLL_DELAYS_MS[retryIndex];
          setPollStatusText(
            `Confirming Paystack settlement (check ${retryIndex + 1} of ${AUTO_POLL_DELAYS_MS.length})...`
          );
          pollTimer = setTimeout(() => {
            void verifyOnce(retryIndex + 1);
          }, delayMs);
          return;
        }
        setPollStatusText("");
        setPendingNote(
          data.error ||
            data.message ||
            "Your payment is not complete yet. Finish on Paystack or check again shortly."
        );
        setState("pending");
        return;
      }

      setState("failed");
      setError(
        data?.error || fetchError || "Payment verification did not succeed."
      );
    }

    void verifyOnce(0);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      if (activeController) activeController.abort();
    };
  }, [reference, attempt, clearBag]);

  return (
    <div className="mx-auto max-w-2xl px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
      <div className="border border-hairline bg-studio p-6 sm:p-10">
        {state === "verifying" && (
          <div role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-coffee">
              <RefreshCw
                size={16}
                strokeWidth={1.5}
                className="shrink-0 animate-spin"
              />
              <p className="text-xs font-medium text-ink-muted">
                Paystack verification
              </p>
            </div>
            <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-normal text-espresso">
              Checking your payment
            </h1>
            <p className="mt-3 text-sm text-ink-secondary break-words">
              Checking reference{" "}
              <span className="break-all tabular-nums text-espresso">
                {reference}
              </span>{" "}
              and reserving your slippers.
            </p>
            {pollStatusText && (
              <p className="mt-2 text-xs text-ink-muted tabular-nums">
                {pollStatusText}
              </p>
            )}
          </div>
        )}

        {state === "pending" && (
          <div role="status" aria-live="polite">
            <div className="flex items-center gap-2 text-coffee">
              <Clock size={18} strokeWidth={1.5} className="shrink-0" />
              <span className="text-xs font-medium">Payment pending</span>
            </div>
            <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-normal text-espresso">
              Waiting for payment
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              {pendingNote}
            </p>
            {order && (
              <dl className="mt-5 grid grid-cols-1 gap-3 border border-hairline bg-alabaster p-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-ink-muted">Order number</dt>
                  <dd className="mt-1 font-medium uppercase text-espresso tabular-nums break-all">
                    {order.orderNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">
                    {order.deliveryMethod === "pickup"
                      ? "Pickup boutique"
                      : "Fulfillment"}
                  </dt>
                  <dd className="mt-1 font-medium text-espresso break-words">
                    {order.deliveryMethod === "pickup"
                      ? order.pickupStore || "In-store pickup"
                      : order.courier || "Standard delivery"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Order total</dt>
                  <dd className="mt-1 font-medium text-espresso tabular-nums">
                    {typeof order.pricing?.totalGHS === "number"
                      ? formatGHS(order.pricing.totalGHS)
                      : "—"}
                  </dd>
                </div>
              </dl>
            )}
            <p className="mt-3 text-xs text-ink-muted tabular-nums break-all">
              Reference: {reference}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 border-t border-hairline pt-6">
              <button
                type="button"
                onClick={() => setAttempt((a) => a + 1)}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                <RefreshCw size={16} strokeWidth={1.5} />
                <span>Check payment status</span>
              </button>
              <Link
                href="/checkout"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Return to checkout
              </Link>
              <Link
                href="/client-services"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-6 text-sm font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Contact Client Services
              </Link>
            </div>
          </div>
        )}

        {state === "oversold" && order && (
          <div role="alert">
            <div className="flex items-center gap-2 text-coffee">
              <AlertTriangle size={18} strokeWidth={1.5} className="shrink-0" />
              <span className="text-xs font-medium tracking-wider uppercase tabular-nums break-all">
                {order.orderNumber}
              </span>
            </div>
            <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-normal text-espresso">
              Payment received — stock review needed
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-secondary break-words">
              We received your Paystack payment
              {typeof order.pricing?.totalGHS === "number" ? (
                <>
                  {" "}
                  of{" "}
                  <strong className="font-medium text-espresso tabular-nums">
                    {formatGHS(order.pricing.totalGHS)}
                  </strong>
                </>
              ) : null}
              , but a size in your bag sold out during checkout. Our team has
              been alerted and will contact you to issue a refund or arrange
              another size.
            </p>
            <dl className="mt-5 grid grid-cols-1 gap-3 border border-hairline bg-alabaster p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-ink-muted">Order number</dt>
                <dd className="mt-1 font-medium uppercase text-espresso tabular-nums break-all">
                  {order.orderNumber}
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Paystack reference</dt>
                <dd className="mt-1 font-medium text-espresso tabular-nums break-all">
                  {reference}
                </dd>
              </div>
            </dl>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 border-t border-hairline pt-6">
              <a
                href={`https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
                  `Hello SLIDESOL Client Services, my payment was received for order ${order.orderNumber} (Paystack reference ${reference}) and requires priority inventory/refund review.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                <MessageCircle size={16} strokeWidth={1.5} />
                <span>Message Client Services on WhatsApp</span>
              </a>
              {isSignedIn ? (
                <Link
                  href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                  className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                >
                  View order details
                </Link>
              ) : (
                <Link
                  href={`/track?orderNumber=${encodeURIComponent(order.orderNumber)}`}
                  className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                >
                  View order status
                </Link>
              )}
              <Link
                href="/client-services"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-6 text-sm font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Client Services desk
              </Link>
            </div>
          </div>
        )}

        {state === "verified" && order && (
          <div>
            <div className="flex items-center gap-2 text-coffee">
              <CheckCircle2 size={18} strokeWidth={1.5} className="shrink-0" />
              <span className="text-xs font-medium tracking-wider uppercase tabular-nums break-all">
                {order.orderNumber}
              </span>
            </div>
            <h1 className="mt-3 font-serif text-3xl sm:text-4xl font-light text-espresso">
              Order confirmed
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-ink-secondary break-words">
              Thank you. Your payment
              {typeof order.pricing?.totalGHS === "number" ? (
                <>
                  {" "}
                  of{" "}
                  <strong className="font-medium text-espresso tabular-nums">
                    {formatGHS(order.pricing.totalGHS)}
                  </strong>
                </>
              ) : null}{" "}
              is confirmed.
              {order.deliveryMethod === "pickup"
                ? ` We are preparing your store pickup${
                    order.pickupStore ? ` at ${order.pickupStore}` : ""
                  }${order.estimatedDelivery ? ` (${order.estimatedDelivery})` : ""}.`
                : order.courier
                  ? ` Scheduled for ${order.courier} delivery${
                      order.estimatedDelivery
                        ? ` (${order.estimatedDelivery})`
                        : ""
                    }.`
                  : ""}
              {order.maskedEmail && (
                <>
                  {" "}
                  Receipt sent to{" "}
                  <span className="break-all text-espresso">
                    {order.maskedEmail}
                  </span>
                  .
                </>
              )}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 border-t border-hairline pt-6">
              {isSignedIn ? (
                <>
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    View order details
                  </Link>
                  <Link
                    href={`/track?orderNumber=${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    Track order timeline
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href={`/track?orderNumber=${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    Track order timeline
                  </Link>
                  <Link
                    href={clerkConfigured ? "/sign-up" : "/account"}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    Create an account
                  </Link>
                </>
              )}
              <Link
                href="/collections/all"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-6 text-sm font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Continue browsing
              </Link>
            </div>
          </div>
        )}

        {state === "failed" && (
          <div role="alert">
            <div className="flex items-center gap-2 text-red-700">
              <AlertCircle size={18} strokeWidth={1.5} className="shrink-0" />
              <span className="text-xs font-medium">Payment not confirmed</span>
            </div>
            <h1 className="mt-3 font-serif text-2xl sm:text-3xl font-normal text-espresso">
              Could not verify payment
            </h1>
            <p className="mt-3 text-sm text-ink-secondary">{error}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4 border-t border-hairline pt-6">
              <Link
                href="/checkout"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Return to checkout
              </Link>
              {reference && (
                <button
                  type="button"
                  onClick={() => setAttempt((a) => a + 1)}
                  className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                >
                  Retry verification
                </button>
              )}
              <Link
                href="/client-services"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-6 text-sm font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Contact Client Services
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CheckoutCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24 text-sm text-ink-secondary">
          Verifying payment...
        </div>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
