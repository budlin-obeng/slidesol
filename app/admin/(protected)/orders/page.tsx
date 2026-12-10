"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Mail,
  MessageSquare,
  ExternalLink,
  Store,
  Truck,
  Globe,
  AlertTriangle,
  Check,
  X,
  Gift,
  RefreshCw,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import { TRACKING_STAGES } from "@/lib/tracking-stages";
import { formatGHS } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";

interface AdminOrderItem {
  productCode: string;
  name: string;
  slug?: string;
  image: string;
  color: string;
  size: string;
  quantity: number;
  unitPriceGHS: number;
}

interface AdminOrderNotification {
  channel: "email" | "sms" | string;
  recipient?: string;
  stage: string;
  message?: string;
  status: string;
  provider?: string;
  sentAt: string;
}

interface AdminOrder {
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
  courier: "Speedaf" | "DHL";
  trackingNumber: string;
  estimatedDelivery: string;
  trackingTimeline: {
    stage: string;
    note: string;
    timestamp: string;
    completed: boolean;
  }[];
  items: AdminOrderItem[];
  pricing: {
    subtotalGHS?: number;
    totalGHS: number;
    shippingFeeGHS: number;
    discountGHS: number;
    discountCode?: string;
  };
  payment: {
    status: "Pending" | "Paid" | "Failed" | "Reversed" | "Disputed";
    paystackReference: string;
    channel: string;
    paidAt?: string;
  };
  giftNote?: string;
  fraudCheck?: {
    score: number;
    level: "low" | "medium" | "review";
    reasons: string[];
    clearedBy?: string;
    clearedAt?: string;
  };
  inventoryDecremented?: boolean;
  oversoldRefundRequired?: boolean;
  notifications?: AdminOrderNotification[];
  createdAt: string;
}

type PaymentFilter = "All" | "Paid" | "Pending" | "Failed" | "Reversed" | "Disputed";
type CourierOption = "Speedaf" | "DHL" | "In-Store Pickup";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

const DEFAULT_ORDER_ITEM_IMG = "/images/products/sld-001-speaker.jpg";
const LOCAL_IMAGE_PATH_RE = /^\/images\/[a-zA-Z0-9/_-]+\.(?:jpe?g|png|webp)$/i;
const CLOUDINARY_UPLOAD_PATH_RE = /^\/[^/]+\/image\/upload\/.+$/;
const DISALLOWED_CLOUDINARY_EXT_RE = /\.(?:svg|html?)$/i;

function isAllowedOrderImageSrc(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (LOCAL_IMAGE_PATH_RE.test(trimmed)) {
    return !trimmed.includes("//") && !trimmed.includes("..");
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "res.cloudinary.com" ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.port !== ""
    ) {
      return false;
    }
    const pathname = parsed.pathname;
    if (
      !CLOUDINARY_UPLOAD_PATH_RE.test(pathname) ||
      pathname.includes("..") ||
      /%2e/i.test(pathname) ||
      DISALLOWED_CLOUDINARY_EXT_RE.test(pathname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function formatShortDateTime(value?: string) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChannelLabel(channel: string): string {
  const lower = channel.toLowerCase();
  if (lower === "sms") return "SMS";
  if (lower === "email") return "Email";
  return channel.charAt(0).toUpperCase() + channel.slice(1).toLowerCase();
}

function formatDispatchStatus(status: string): string {
  if (!status) return "Unknown";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

function getDisplayedCurrentStage(
  timeline: AdminOrder["trackingTimeline"]
): string {
  if (timeline.some((s) => s.stage === "Delivered" && s.completed)) {
    return "Delivered";
  }
  if (timeline.some((s) => s.stage === "Delivery Exception" && s.completed)) {
    return "Delivery Exception";
  }
  return (
    [...timeline]
      .reverse()
      .find((s) => s.completed && s.stage !== "Delivery Exception")?.stage ||
    "Order Confirmed"
  );
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "inspector">("list");

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("All");

  // Inspector Editor Fields
  const [trackingInput, setTrackingInput] = useState("");
  const [courierInput, setCourierInput] = useState<CourierOption>("Speedaf");
  const [etaInput, setEtaInput] = useState("");
  const [addressNoteInput, setAddressNoteInput] = useState("");
  const [stageInput, setStageInput] = useState<string>("Processing");
  const [noteInput, setNoteInput] = useState("");
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [resendingNotification, setResendingNotification] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [generatingWaybill, setGeneratingWaybill] = useState(false);
  const [waybillFeedback, setWaybillFeedback] = useState<{
    type: "success" | "error";
    text: string;
    labelUrl?: string;
  } | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const initialOrderParamRef = useRef<string | null>(null);
  const consumedInitialParamRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ord = params.get("order");
    if (ord) {
      initialOrderParamRef.current = ord.trim().toUpperCase();
    }
  }, []);

  const hydrateInspectorInputs = useCallback((order: AdminOrder) => {
    setTrackingInput(order.trackingNumber || "");
    setCourierInput(
      order.deliveryMethod === "pickup" ? "In-Store Pickup" : order.courier
    );
    setEtaInput(order.estimatedDelivery || "");
    setAddressNoteInput(
      order.shippingAddress.landmarkOrGps ||
        order.shippingAddress.streetAddress ||
        ""
    );
    const nextUncompleted =
      order.trackingTimeline.find(
        (s) => !s.completed && s.stage !== "Delivery Exception"
      )?.stage || "Delivered";
    setStageInput(nextUncompleted);
    setConfirmingPayment(false);
  }, []);

  const loadOrders = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!options?.silent) setLoading(true);
      setError("");
      try {
        const res = await fetch("/api/orders?scope=admin");
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to load orders.");
          return;
        }
        const list: AdminOrder[] = data.orders || [];
        setOrders(list);
        setSelected((prev) => {
          if (
            !consumedInitialParamRef.current &&
            initialOrderParamRef.current
          ) {
            const matched = list.find(
              (o) =>
                o.orderNumber.toUpperCase() === initialOrderParamRef.current
            );
            consumedInitialParamRef.current = true;
            if (matched) {
              hydrateInspectorInputs(matched);
              setMobileView("inspector");
              return matched;
            }
          }
          if (prev) {
            const refreshed =
              list.find((o) => o.orderNumber === prev.orderNumber) || null;
            if (refreshed) {
              hydrateInspectorInputs(refreshed);
              return refreshed;
            }
          }
          if (list[0]) {
            hydrateInspectorInputs(list[0]);
            return list[0];
          }
          return null;
        });
      } catch {
        setError("Network error while loading orders.");
      } finally {
        if (!options?.silent) setLoading(false);
      }
    },
    [hydrateInspectorInputs]
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const paymentCounts = useMemo(() => {
    const counts: Record<PaymentFilter, number> = {
      All: orders.length,
      Paid: 0,
      Pending: 0,
      Failed: 0,
      Reversed: 0,
      Disputed: 0,
    };
    for (const o of orders) {
      if (o.payment.status === "Paid") counts.Paid += 1;
      else if (o.payment.status === "Pending") counts.Pending += 1;
      else if (o.payment.status === "Failed") counts.Failed += 1;
      else if (o.payment.status === "Reversed") counts.Reversed += 1;
      else if (o.payment.status === "Disputed") counts.Disputed += 1;
    }
    return counts;
  }, [orders]);

  const visiblePaymentFilters = useMemo(() => {
    const base: PaymentFilter[] = ["All", "Paid", "Pending", "Failed"];
    if (paymentCounts.Reversed > 0) base.push("Reversed");
    if (paymentCounts.Disputed > 0) base.push("Disputed");
    return base;
  }, [paymentCounts]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((ord) => {
      if (paymentFilter !== "All" && ord.payment.status !== paymentFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.customer.fullName.toLowerCase().includes(q) ||
        ord.customer.email.toLowerCase().includes(q) ||
        (ord.trackingNumber || "").toLowerCase().includes(q) ||
        (ord.pickupStore || "").toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, paymentFilter]);

  // Keep inspector synchronized whenever active search/filter excludes the selected order
  useEffect(() => {
    if (loading) return;
    if (filteredOrders.length === 0) {
      if (selected !== null) {
        setSelected(null);
        setMobileView("list");
      }
      return;
    }
    if (
      !selected ||
      !filteredOrders.some((o) => o.orderNumber === selected.orderNumber)
    ) {
      const nextOrder = filteredOrders[0];
      setSelected(nextOrder);
      hydrateInspectorInputs(nextOrder);
      setNoteInput("");
    }
  }, [filteredOrders, loading, selected, hydrateInspectorInputs]);

  function selectOrder(order: AdminOrder) {
    setSelected(order);
    hydrateInspectorInputs(order);
    setNoteInput("");
    setFeedback("");
    setResendFeedback(null);
    setWaybillFeedback(null);
    setError("");
    setMobileView("inspector");
    if (typeof window !== "undefined" && window.innerWidth < 1280) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function handleResendNotification(order: AdminOrder) {
    if (resendingNotification) return;
    setResendingNotification(true);
    setResendFeedback(null);

    const failedEntries = (order.notifications || []).filter(
      (n) => n.status.toLowerCase() === "failed"
    );
    const hasFailedEmail = failedEntries.some(
      (n) => n.channel.toLowerCase() === "email"
    );
    const hasFailedSms = failedEntries.some(
      (n) => n.channel.toLowerCase() === "sms"
    );
    const channel: "email" | "sms" | "both" =
      hasFailedEmail && !hasFailedSms
        ? "email"
        : hasFailedSms && !hasFailedEmail
          ? "sms"
          : "both";

    const result = await safeFetchJson<{
      ok?: boolean;
      message?: string;
      error?: string;
    }>(
      `/api/orders/${encodeURIComponent(order.orderNumber)}/resend-notification`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      }
    );

    if (!result.ok || result.data?.ok === false) {
      setResendFeedback({
        type: "error",
        text:
          result.data?.error ||
          result.error ||
          "Could not resend notification.",
      });
    } else {
      setResendFeedback({
        type: "success",
        text:
          result.data?.message ||
          "Notification resent to the customer.",
      });
      await loadOrders({ silent: true });
    }
    setResendingNotification(false);
  }

  async function handleGenerateWaybill(order: AdminOrder) {
    if (generatingWaybill) return;
    setGeneratingWaybill(true);
    setWaybillFeedback(null);

    const result = await safeFetchJson<{
      ok?: boolean;
      trackingNumber?: string;
      labelUrl?: string;
      error?: string;
    }>(
      `/api/orders/${encodeURIComponent(order.orderNumber)}/waybill`,
      {
        method: "POST",
      }
    );

    if (!result.ok || !result.data?.ok || !result.data.trackingNumber) {
      setWaybillFeedback({
        type: "error",
        text:
          result.data?.error ||
          result.error ||
          "Could not generate courier waybill.",
      });
    } else {
      setTrackingInput(result.data.trackingNumber);
      setWaybillFeedback({
        type: "success",
        text: `Waybill ${result.data.trackingNumber} generated and saved.`,
        labelUrl: result.data.labelUrl,
      });
      await loadOrders({ silent: true });
    }
    setGeneratingWaybill(false);
  }

  function buildLogisticsPayload(order: AdminOrder): Record<string, unknown> {
    const isGhanaOrder =
      order.shippingAddress.country.trim().toLowerCase() === "ghana";
    const shippingAddressPatch = isGhanaOrder
      ? { landmarkOrGps: addressNoteInput.trim() }
      : { streetAddress: addressNoteInput.trim() };

    const payload: Record<string, unknown> = {
      courier: courierInput,
      deliveryMethod:
        courierInput === "In-Store Pickup" ? "pickup" : "delivery",
      trackingNumber: trackingInput.trim(),
      shippingAddress: shippingAddressPatch,
    };

    if (etaInput.trim()) {
      payload.estimatedDelivery = etaInput.trim();
    }
    return payload;
  }

  async function handleUpdateOrder(
    payload: Record<string, unknown>,
    successMsg?: string
  ) {
    if (!selected || saving) return;
    setSaving(true);
    setFeedback("");
    setError("");
    try {
      const res = await fetch(`/api/orders/${selected.orderNumber}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update order.");
      } else if (data.oversold) {
        setConfirmingPayment(false);
        setError(
          "Oversold — stock was exhausted mid-checkout and rolled back. Manual refund required; inventory was not decremented."
        );
        await loadOrders({ silent: true });
      } else {
        setConfirmingPayment(false);
        setFeedback(
          successMsg ||
            (data.notificationDispatched
              ? "Order updated and client notifications dispatched."
              : "Order details saved.")
        );
        if (payload.stage) setNoteInput("");
        await loadOrders({ silent: true });
      }
    } catch {
      setError("Network error while updating order.");
    } finally {
      setSaving(false);
    }
  }

  function handleSaveLogistics() {
    if (!selected) return;
    handleUpdateOrder(
      buildLogisticsPayload(selected),
      "Logistics and delivery details saved."
    );
  }

  function handleMarkStage() {
    if (!selected) return;
    handleUpdateOrder({
      ...buildLogisticsPayload(selected),
      stage: stageInput,
      note: noteInput.trim(),
    });
  }

  const selectedItems = selected?.items || [];
  const selectedSubtotalGHS = selected
    ? typeof selected.pricing.subtotalGHS === "number"
      ? selected.pricing.subtotalGHS
      : selectedItems.reduce((sum, i) => sum + i.unitPriceGHS * i.quantity, 0)
    : 0;
  const recentNotifications = selected?.notifications
    ? [...selected.notifications].reverse()
    : [];
  const selectedHasFailedNotification = recentNotifications.some(
    (n) => n.status.toLowerCase() === "failed"
  );
  const selectedIsPaymentReversedOrDisputed =
    selected?.payment.status === "Reversed" ||
    selected?.payment.status === "Disputed";
  const selectedHasActiveFraudHold = Boolean(
    selected?.fraudCheck?.level === "review" && !selected?.fraudCheck?.clearedAt
  );
  const canGenerateWaybill = Boolean(
    selected &&
      selected.payment.status === "Paid" &&
      selected.deliveryMethod !== "pickup" &&
      courierInput !== "In-Store Pickup" &&
      !selected.trackingNumber?.trim() &&
      !trackingInput.trim()
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="border-b border-hairline pb-4 sm:pb-5">
        <p className="text-xs text-ink-muted">Fulfillment &amp; logistics</p>
        <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
          Orders &amp; unified 10-stage tracking
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-[4px] border border-red-300 bg-red-50 py-1.5 pl-4 pr-1.5 text-xs text-red-800"
        >
          <span className="py-1.5 leading-snug">{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] text-red-800 hover:bg-red-100/70 transition-colors duration-150 ${FOCUS_RING}`}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[4px] border border-coffee/40 bg-studio py-1.5 pl-4 pr-1.5 text-xs text-espresso"
        >
          <span className="inline-flex items-start gap-2 py-1.5 leading-snug">
            <Check
              size={16}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-coffee"
            />
            <span>{feedback}</span>
          </span>
          <button
            type="button"
            aria-label="Dismiss status message"
            onClick={() => setFeedback("")}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] text-ink-muted hover:bg-alabaster hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="text-xs text-ink-muted">
          Loading orders...
        </p>
      ) : orders.length === 0 ? (
        <div className="rounded-[6px] border border-hairline bg-studio p-6 text-xs text-ink-muted sm:p-8">
          No orders recorded yet.
        </div>
      ) : (
        <div className="space-y-4 lg:space-y-5">
          {/* Search & Payment Filter Bar */}
          <div className="flex flex-col gap-3 rounded-[6px] border border-hairline bg-studio p-3.5 sm:p-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="relative flex-1 xl:max-w-md">
              <Search
                size={16}
                strokeWidth={1.5}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order number, customer name, or email..."
                aria-label="Search orders"
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster pl-9 pr-3 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {visiblePaymentFilters.map(
                (status) => {
                  const active = paymentFilter === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setPaymentFilter(status)}
                      className={`h-11 rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 lg:h-9 ${FOCUS_RING} ${
                        active
                          ? "border-espresso bg-espresso text-alabaster"
                          : "border-hairline bg-alabaster text-ink-secondary hover:border-espresso hover:text-espresso"
                      }`}
                    >
                      {status} ({paymentCounts[status]})
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Mobile, Tablet & 1024px View Switcher (Master-detail splits at xl) */}
          <div className="grid grid-cols-2 gap-2 xl:hidden">
            <button
              type="button"
              onClick={() => setMobileView("list")}
              className={`h-11 rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 ${FOCUS_RING} ${
                mobileView === "list"
                  ? "border-espresso bg-espresso text-alabaster"
                  : "border-hairline bg-studio text-espresso hover:border-espresso"
              }`}
            >
              Orders ({filteredOrders.length})
            </button>
            <button
              type="button"
              disabled={!selected}
              onClick={() => setMobileView("inspector")}
              className={`h-11 truncate rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 disabled:opacity-50 ${FOCUS_RING} ${
                mobileView === "inspector"
                  ? "border-espresso bg-espresso text-alabaster"
                  : "border-hairline bg-studio text-espresso hover:border-espresso"
              }`}
            >
              {selected ? selected.orderNumber : "Inspector"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Left: Filtered Orders List (sticky scrollable rail at xl+) */}
            <div
              className={`${
                mobileView === "list" ? "block" : "hidden"
              } min-w-0 overflow-hidden rounded-[6px] border border-hairline bg-studio xl:sticky xl:top-8 xl:col-span-5 xl:block xl:max-h-[calc(100dvh-4rem)] xl:self-start xl:overflow-y-auto overscroll-contain`}
            >
              {filteredOrders.length === 0 ? (
                <div className="space-y-3 p-6 text-xs text-ink-muted">
                  <p>No orders match your current search and payment filter.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setPaymentFilter("All");
                    }}
                    className={`h-11 rounded-[4px] border border-hairline bg-alabaster px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-hairline">
                  {filteredOrders.map((order) => {
                    const latestStage = getDisplayedCurrentStage(
                      order.trackingTimeline
                    );
                    const isSelected =
                      selected?.orderNumber === order.orderNumber;
                    const isPickup = order.deliveryMethod === "pickup";
                    const hasFailedNotif = (order.notifications || []).some(
                      (n) => n.status.toLowerCase() === "failed"
                    );
                    const isReversedOrDisputed =
                      order.payment.status === "Reversed" ||
                      order.payment.status === "Disputed";
                    return (
                      <button
                        key={order.orderNumber}
                        type="button"
                        onClick={() => selectOrder(order)}
                        className={`block w-full p-4 text-left transition-colors duration-150 ${FOCUS_RING} ${
                          isSelected ? "bg-beige/60" : "hover:bg-alabaster"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                          <span className="min-w-0 truncate text-xs font-medium uppercase tracking-wider text-espresso tabular-nums">
                            {order.orderNumber}
                          </span>
                          <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                            {order.oversoldRefundRequired && (
                              <span className="rounded-[3px] border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-800">
                                Oversold
                              </span>
                            )}
                            {order.fraudCheck?.level === "review" &&
                              !order.fraudCheck?.clearedAt && (
                                <span className="rounded-[3px] border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                  Fraud hold
                                </span>
                              )}
                            {isReversedOrDisputed && (
                              <span className="rounded-[3px] border border-red-700 bg-red-700 px-1.5 py-0.5 text-[10px] font-medium text-white">
                                {order.payment.status === "Disputed"
                                  ? "Payment disputed — do not ship"
                                  : "Payment reversed — do not ship"}
                              </span>
                            )}
                            {hasFailedNotif && (
                              <span className="rounded-[3px] border border-amber-400 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                                Alert failed
                              </span>
                            )}
                            {!isReversedOrDisputed && (
                              <span
                                className={`text-[11px] font-medium ${
                                  order.payment.status === "Paid"
                                    ? "text-coffee"
                                    : order.payment.status === "Failed"
                                      ? "text-red-700"
                                      : isSelected
                                        ? "text-ink-secondary"
                                        : "text-ink-muted"
                                }`}
                              >
                                {order.payment.status}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="mt-1 truncate text-sm font-medium text-espresso">
                          {order.customer.fullName}
                        </p>
                        <p
                          className={`truncate text-[11px] ${
                            isSelected
                              ? "text-ink-secondary"
                              : "text-ink-muted"
                          }`}
                        >
                          {order.customer.email}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-ink-secondary tabular-nums">
                          <span className="truncate">
                            {isPickup ? "In-store pickup" : order.courier} ·{" "}
                            {latestStage}
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-medium text-espresso">
                            {formatGHS(order.pricing.totalGHS)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Order Inspector */}
            {selected && (
              <div
                className={`${
                  mobileView === "inspector" ? "block" : "hidden"
                } min-w-0 space-y-6 xl:col-span-7 xl:block`}
              >
                <div className="space-y-6 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
                  <button
                    type="button"
                    onClick={() => setMobileView("list")}
                    className={`inline-flex h-11 items-center gap-1.5 rounded-[4px] border border-hairline bg-alabaster px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 xl:hidden ${FOCUS_RING}`}
                  >
                    <ArrowLeft size={16} strokeWidth={1.5} />
                    <span>Back to orders</span>
                  </button>

                  {selectedIsPaymentReversedOrDisputed && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-[4px] border border-red-700 bg-red-700 px-4 py-3 text-xs text-white"
                    >
                      <AlertTriangle
                        size={16}
                        strokeWidth={1.5}
                        className="mt-0.5 shrink-0 text-white"
                      />
                      <div>
                        <p className="font-semibold">
                          {selected.payment.status === "Disputed"
                            ? "Payment disputed — do not ship"
                            : "Payment reversed — do not ship"}
                        </p>
                        <p className="mt-0.5 leading-relaxed text-red-50">
                          Paystack reported a{" "}
                          {selected.payment.status.toLowerCase()} payment for
                          this order. Hold fulfillment and verify settlement in
                          your Paystack dashboard before taking action.
                        </p>
                      </div>
                    </div>
                  )}

                  {selected.oversoldRefundRequired && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-[4px] border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800"
                    >
                      <AlertTriangle
                        size={16}
                        strokeWidth={1.75}
                        className="mt-0.5 shrink-0 text-red-700"
                      />
                      <div>
                        <p className="font-semibold text-red-900">
                          Oversold — manual refund required
                        </p>
                        <p className="mt-0.5 leading-relaxed">
                          Stock was exhausted mid-checkout and any partial
                          inventory decrement was rolled back. Do not fulfill
                          this order — issue a manual refund via Paystack and
                          notify the customer.
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedHasActiveFraudHold && selected.fraudCheck && (
                    <div
                      role="alert"
                      className="flex flex-col gap-3 rounded-[4px] border border-amber-400 bg-amber-50/70 px-4 py-3.5 text-xs text-espresso sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <ShieldAlert
                          size={16}
                          strokeWidth={1.5}
                          className="mt-0.5 shrink-0 text-amber-900"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-amber-950">
                              Fraud review hold
                            </p>
                            {typeof selected.fraudCheck.score === "number" && (
                              <span className="text-[11px] text-amber-900 tabular-nums">
                                Risk score {selected.fraudCheck.score}
                              </span>
                            )}
                          </div>
                          {selected.fraudCheck.reasons.length > 0 ? (
                            <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-ink-secondary">
                              {selected.fraudCheck.reasons.map((reason, idx) => (
                                <li key={`${reason}-${idx}`}>{reason}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-ink-secondary">
                              Verify customer details and Paystack settlement
                              before dispatch.
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          handleUpdateOrder(
                            { clearFraudHold: true },
                            `Fraud review hold cleared for ${selected.orderNumber}.`
                          )
                        }
                        className={`h-11 shrink-0 rounded-[4px] border border-espresso bg-studio px-3.5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 disabled:opacity-60 lg:h-9 ${FOCUS_RING}`}
                      >
                        {saving ? "Clearing..." : "Approve & clear hold"}
                      </button>
                    </div>
                  )}

                  {/* Customer & Payment Header */}
                  <div className="flex flex-col gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-ink-muted tabular-nums">
                          {selected.orderNumber}
                        </p>
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          · {formatShortDateTime(selected.createdAt)}
                        </span>
                      </div>
                      <h2 className="mt-1 font-serif text-xl text-espresso sm:text-2xl">
                        {selected.customer.fullName}
                      </h2>
                      <p className="mt-0.5 break-words [overflow-wrap:anywhere] text-xs text-ink-secondary tabular-nums">
                        {selected.customer.email} · {selected.customer.phone}
                      </p>
                      <div className="mt-2">
                        <Link
                          href={`/account/orders/${encodeURIComponent(selected.orderNumber)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex min-h-11 items-center gap-1.5 rounded-[2px] text-xs font-medium text-coffee hover:underline lg:min-h-0 lg:text-[11px] ${FOCUS_RING}`}
                        >
                          <span>Open customer receipt</span>
                          <ExternalLink size={16} strokeWidth={1.5} />
                        </Link>
                      </div>
                    </div>

                    <div className="shrink-0 text-left text-xs tabular-nums sm:text-right">
                      <p className="text-base font-medium text-espresso">
                        {formatGHS(selected.pricing.totalGHS)}
                      </p>
                      <p
                        className={
                          selected.payment.status === "Paid"
                            ? "font-medium text-coffee"
                            : selected.payment.status === "Failed" ||
                                selectedIsPaymentReversedOrDisputed
                              ? "font-medium text-red-700"
                              : "text-ink-muted"
                        }
                      >
                        Paystack: {selected.payment.status}
                        {selected.payment.channel
                          ? ` (${selected.payment.channel})`
                          : ""}
                      </p>
                      {selectedIsPaymentReversedOrDisputed && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-[3px] border border-red-700 bg-red-700 px-2 py-0.5 text-[11px] font-medium text-white">
                          <AlertTriangle size={16} strokeWidth={1.5} />
                          <span>
                            {selected.payment.status === "Disputed"
                              ? "Payment disputed — do not ship"
                              : "Payment reversed — do not ship"}
                          </span>
                        </span>
                      )}
                      {selected.oversoldRefundRequired && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-[3px] border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">
                          <AlertTriangle size={16} strokeWidth={1.5} />
                          <span>Oversold — manual refund required</span>
                        </span>
                      )}
                      {selected.payment.status !== "Paid" &&
                        !selectedIsPaymentReversedOrDisputed &&
                        !selected.oversoldRefundRequired && (
                        <div className="mt-2">
                          {confirmingPayment ? (
                            <div className="space-y-2 rounded-[4px] border border-hairline bg-alabaster p-2.5 text-left">
                              <p className="text-[11px] leading-snug text-espresso">
                                Mark{" "}
                                <span className="font-medium uppercase">
                                  {selected.orderNumber}
                                </span>{" "}
                                paid and decrement stock?
                              </p>
                              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    handleUpdateOrder(
                                      { markPaid: true },
                                      `Payment confirmed for ${selected.orderNumber} and stock updated.`
                                    )
                                  }
                                  className={`h-11 rounded-[4px] bg-coffee px-3 text-xs font-medium text-alabaster hover:bg-espresso transition-colors duration-150 disabled:opacity-60 lg:h-9 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                                >
                                  {saving ? "Confirming..." : "Confirm paid"}
                                </button>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => setConfirmingPayment(false)}
                                  className={`h-11 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 lg:h-9 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => setConfirmingPayment(true)}
                              className={`min-h-11 rounded-[4px] bg-coffee px-3.5 py-2 text-xs font-medium text-alabaster hover:bg-espresso transition-colors duration-150 disabled:opacity-60 lg:min-h-9 lg:px-3 lg:py-1.5 lg:text-[11px] ${FOCUS_RING}`}
                            >
                              Confirm payment &amp; decrement stock
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ordered Slippers List & Pricing Breakdown */}
                  <div className="rounded-[4px] border border-hairline bg-alabaster/50 p-4">
                    <div className="flex items-center justify-between border-b border-hairline pb-2.5">
                      <p className="text-xs font-medium text-espresso">
                        Ordered slippers
                      </p>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {selectedItems.reduce((s, i) => s + i.quantity, 0)}{" "}
                        pairs
                      </span>
                    </div>

                    {selectedItems.length === 0 ? (
                      <p className="py-3 text-xs text-ink-muted">
                        No line items recorded.
                      </p>
                    ) : (
                      <div className="divide-y divide-hairline">
                        {selectedItems.map((item) => (
                          <div
                            key={`${item.productCode}-${item.color}-${item.size}`}
                            className="flex items-center gap-3 py-3"
                          >
                            <div className="relative h-14 w-11 shrink-0 overflow-hidden border border-hairline bg-studio">
                              <Image
                                src={
                                  isAllowedOrderImageSrc(item.image)
                                    ? item.image.trim()
                                    : DEFAULT_ORDER_ITEM_IMG
                                }
                                alt={item.name}
                                fill
                                sizes="44px"
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-medium uppercase text-ink-muted tabular-nums">
                                {item.productCode}
                              </p>
                              <p className="truncate text-xs font-medium text-espresso">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-ink-secondary tabular-nums">
                                {item.color} · EU {item.size} · Qty{" "}
                                {item.quantity} × {formatGHS(item.unitPriceGHS)}
                              </p>
                            </div>
                            <span className="shrink-0 whitespace-nowrap text-xs font-medium text-espresso tabular-nums">
                              {formatGHS(item.unitPriceGHS * item.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <dl className="mt-3 space-y-1.5 border-t border-hairline pt-3 text-xs tabular-nums">
                      <div className="flex justify-between text-ink-secondary">
                        <dt>Subtotal</dt>
                        <dd>{formatGHS(selectedSubtotalGHS)}</dd>
                      </div>
                      {selected.pricing.discountGHS > 0 && (
                        <div className="flex justify-between text-coffee">
                          <dt>
                            Discount
                            {selected.pricing.discountCode
                              ? ` (${selected.pricing.discountCode})`
                              : ""}
                          </dt>
                          <dd>−{formatGHS(selected.pricing.discountGHS)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between text-ink-secondary">
                        <dt>
                          {selected.deliveryMethod === "pickup"
                            ? "In-store pickup"
                            : `Shipping (${selected.courier})`}
                        </dt>
                        <dd>{formatGHS(selected.pricing.shippingFeeGHS)}</dd>
                      </div>
                      <div className="flex justify-between border-t border-hairline pt-2 text-sm font-medium text-espresso">
                        <dt>Total (GHS)</dt>
                        <dd>{formatGHS(selected.pricing.totalGHS)}</dd>
                      </div>
                    </dl>
                  </div>

                  {/* Delivery Destination Summary */}
                  <div className="space-y-1 rounded-[4px] border border-hairline bg-alabaster p-3.5 text-xs text-ink-secondary sm:p-4">
                    <p className="inline-flex items-center gap-1.5 font-medium text-espresso">
                      {selected.deliveryMethod === "pickup" ? (
                        <Store
                          size={16}
                          strokeWidth={1.5}
                          className="text-coffee"
                        />
                      ) : selected.courier === "DHL" ? (
                        <Globe
                          size={16}
                          strokeWidth={1.5}
                          className="text-coffee"
                        />
                      ) : (
                        <Truck
                          size={16}
                          strokeWidth={1.5}
                          className="text-coffee"
                        />
                      )}
                      <span>
                        {selected.deliveryMethod === "pickup"
                          ? "In-store pickup location"
                          : "Delivery destination"}
                      </span>
                    </p>
                    {selected.deliveryMethod === "pickup" ? (
                      <p className="text-espresso">
                        {selected.pickupStore || selected.shippingAddress.city}
                      </p>
                    ) : (
                      <>
                        <p>
                          {selected.shippingAddress.city}
                          {selected.shippingAddress.region
                            ? `, ${selected.shippingAddress.region}`
                            : ""}
                          , {selected.shippingAddress.country}
                        </p>
                        {selected.shippingAddress.landmarkOrGps && (
                          <p className="break-words tabular-nums">
                            Landmark / GPS:{" "}
                            {selected.shippingAddress.landmarkOrGps}
                          </p>
                        )}
                        {selected.shippingAddress.streetAddress && (
                          <p className="break-words tabular-nums">
                            {selected.shippingAddress.streetAddress}{" "}
                            {selected.shippingAddress.postalCode}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  {/* Gift Note Callout (when present) */}
                  {selected.giftNote?.trim() && (
                    <div className="flex items-start gap-2.5 rounded-[4px] border border-coffee/30 bg-beige/40 p-3.5 text-xs text-espresso sm:p-4">
                      <Gift
                        size={16}
                        strokeWidth={1.5}
                        className="mt-0.5 shrink-0 text-coffee"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-espresso">
                          Gift note:{" "}
                          <span className="font-normal text-ink-secondary">
                            {selected.giftNote.trim()}
                          </span>
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Courier, Tracking, ETA & Shipping Note Editor */}
                  <div className="space-y-3 border-t border-hairline pt-5">
                    <p className="text-xs font-medium text-espresso">
                      Courier, tracking &amp; delivery details
                    </p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="order-courier"
                          className="mb-1 block text-xs text-ink-muted"
                        >
                          Courier / method
                        </label>
                        <select
                          id="order-courier"
                          value={courierInput}
                          onChange={(e) =>
                            setCourierInput(e.target.value as CourierOption)
                          }
                          className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-2.5 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                        >
                          <option value="Speedaf">Speedaf (Ghana)</option>
                          <option value="DHL">DHL (International)</option>
                          <option value="In-Store Pickup">
                            In-store pickup (Ghana)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="order-tracking"
                          className="mb-1 block text-xs text-ink-muted"
                        >
                          Tracking / waybill number
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          <input
                            id="order-tracking"
                            type="text"
                            value={trackingInput}
                            onChange={(e) => setTrackingInput(e.target.value)}
                            placeholder="SPD-GH-0000000 or DHL-0000000000"
                            className={`h-11 min-w-0 flex-1 rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso tabular-nums focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                          />
                          {canGenerateWaybill && (
                            <button
                              type="button"
                              disabled={generatingWaybill || saving}
                              onClick={() => handleGenerateWaybill(selected)}
                              className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 disabled:opacity-60 lg:h-10 ${FOCUS_RING}`}
                            >
                              {generatingWaybill && (
                                <Loader2
                                  size={16}
                                  strokeWidth={1.5}
                                  className="animate-spin text-coffee"
                                />
                              )}
                              <span>
                                {generatingWaybill
                                  ? "Generating..."
                                  : "Generate waybill"}
                              </span>
                            </button>
                          )}
                        </div>
                        {waybillFeedback && (
                          <p
                            role={
                              waybillFeedback.type === "error"
                                ? "alert"
                                : "status"
                            }
                            className={`mt-1.5 text-[11px] leading-snug ${
                              waybillFeedback.type === "error"
                                ? "text-red-700"
                                : "text-coffee"
                            }`}
                          >
                            {waybillFeedback.text}
                            {waybillFeedback.labelUrl && (
                              <>
                                {" "}
                                <a
                                  href={waybillFeedback.labelUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline hover:text-espresso"
                                >
                                  Open label
                                </a>
                              </>
                            )}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="order-eta"
                          className="mb-1 block text-xs text-ink-muted"
                        >
                          Estimated delivery window
                        </label>
                        <input
                          id="order-eta"
                          type="text"
                          value={etaInput}
                          onChange={(e) => setEtaInput(e.target.value)}
                          placeholder="1–2 business days"
                          className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso tabular-nums focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="order-address-note"
                          className="mb-1 block text-xs text-ink-muted"
                        >
                          {selected.shippingAddress.country.toLowerCase() ===
                          "ghana"
                            ? "Landmark / GhanaPost GPS note"
                            : "Street address note"}
                        </label>
                        <input
                          id="order-address-note"
                          type="text"
                          value={addressNoteInput}
                          onChange={(e) => setAddressNoteInput(e.target.value)}
                          placeholder="Delivery landmark or dispatch note"
                          className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveLogistics}
                      className={`h-11 w-full rounded-[4px] border border-espresso px-4 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 disabled:opacity-60 sm:w-auto lg:h-9 ${FOCUS_RING}`}
                    >
                      Save logistics
                    </button>
                  </div>

                  {/* Advance 10-Stage Timeline */}
                  {(() => {
                    const isUnpaid = selected.payment.status !== "Paid";
                    const isOversold = Boolean(selected.oversoldRefundRequired);
                    const isPostPaymentStage = stageInput !== "Order Confirmed";
                    const stageDisabled =
                      isPostPaymentStage && (isUnpaid || isOversold);
                    return (
                      <div className="space-y-3 border-t border-hairline pt-5">
                        <p className="text-xs font-medium text-espresso">
                          Advance 10-stage tracking timeline (triggers email/SMS
                          dispatch)
                        </p>
                        {isOversold ? (
                          <p className="text-xs text-red-700">
                            Oversold — manual refund required. Post-payment
                            fulfillment stages are disabled.
                          </p>
                        ) : selectedIsPaymentReversedOrDisputed ? (
                          <p className="text-xs font-medium text-red-700">
                            {selected.payment.status === "Disputed"
                              ? "Payment disputed — do not ship. Post-payment fulfillment stages are disabled."
                              : "Payment reversed — do not ship. Post-payment fulfillment stages are disabled."}
                          </p>
                        ) : isUnpaid ? (
                          <p className="text-xs text-ink-muted">
                            Confirm payment before advancing post-payment
                            fulfillment stages.
                          </p>
                        ) : null}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="order-stage"
                              className="mb-1 block text-xs text-ink-muted"
                            >
                              Next tracking stage
                            </label>
                            <select
                              id="order-stage"
                              value={stageInput}
                              onChange={(e) => setStageInput(e.target.value)}
                              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                            >
                              {TRACKING_STAGES.map((stage) => {
                                const optionDisabled =
                                  (isUnpaid || isOversold) &&
                                  stage !== "Order Confirmed";
                                return (
                                  <option
                                    key={stage}
                                    value={stage}
                                    disabled={optionDisabled}
                                  >
                                    {stage}
                                  </option>
                                );
                              })}
                            </select>
                          </div>
                          <div>
                            <label
                              htmlFor="order-stage-note"
                              className="mb-1 block text-xs text-ink-muted"
                            >
                              Shipping note (optional)
                            </label>
                            <input
                              id="order-stage-note"
                              type="text"
                              value={noteInput}
                              onChange={(e) => setNoteInput(e.target.value)}
                              placeholder="Dispatched from Osu hub"
                              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={saving || stageDisabled}
                          onClick={handleMarkStage}
                          className={`h-11 w-full rounded-[4px] bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto lg:h-9 ${FOCUS_RING}`}
                        >
                          {saving ? "Updating..." : `Mark stage: ${stageInput}`}
                        </button>
                      </div>
                    );
                  })()}

                  {/* Stage Progress Grid */}
                  <div className="border-t border-hairline pt-4">
                    <p className="mb-3 text-xs text-ink-muted">
                      Current stage completion
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-3 2xl:grid-cols-5">
                      {selected.trackingTimeline.map((step) => (
                        <div
                          key={step.stage}
                          title={step.note || step.stage}
                          className={`min-w-0 break-words rounded-[4px] border p-2.5 text-[11px] leading-snug ${
                            step.completed
                              ? "border-coffee bg-beige/50 font-medium text-espresso"
                              : "border-hairline bg-alabaster text-ink-muted"
                          }`}
                        >
                          <p>{step.stage}</p>
                          {step.completed && (
                            <p className="mt-1 text-[11px] font-normal text-ink-secondary tabular-nums">
                              {formatShortDateTime(step.timestamp)}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recent Email/SMS Notification Dispatch Log */}
                  <div className="border-t border-hairline pt-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium text-espresso">
                          Notification dispatch log
                        </p>
                        {selectedHasFailedNotification && (
                          <span className="inline-flex items-center gap-1 rounded-[3px] border border-amber-400 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                            <AlertTriangle size={16} strokeWidth={1.5} />
                            <span>Failed notification</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-ink-muted tabular-nums">
                          {recentNotifications.length} logged
                        </span>
                        <button
                          type="button"
                          disabled={resendingNotification}
                          onClick={() => handleResendNotification(selected)}
                          className={`inline-flex h-11 items-center gap-1.5 rounded-[4px] border px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-60 lg:h-8 lg:px-2.5 lg:text-[11px] ${FOCUS_RING} ${
                            selectedHasFailedNotification
                              ? "border-espresso bg-espresso text-alabaster hover:bg-coffee"
                              : "border-hairline bg-studio text-espresso hover:border-espresso"
                          }`}
                        >
                          <RefreshCw
                            size={16}
                            strokeWidth={1.5}
                            className={
                              resendingNotification ? "animate-spin" : ""
                            }
                          />
                          <span>
                            {resendingNotification
                              ? "Resending..."
                              : "Resend notification"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {resendFeedback && (
                      <div
                        role={
                          resendFeedback.type === "error" ? "alert" : "status"
                        }
                        className={`mb-3 rounded-[4px] border px-3 py-2 text-xs ${
                          resendFeedback.type === "error"
                            ? "border-red-300 bg-red-50 text-red-800"
                            : "border-coffee/40 bg-alabaster text-espresso"
                        }`}
                      >
                        {resendFeedback.text}
                      </div>
                    )}

                    {recentNotifications.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        No email or SMS notifications dispatched for this order
                        yet.
                      </p>
                    ) : (
                      <ul className="max-h-56 divide-y divide-hairline overflow-y-auto rounded-[4px] border border-hairline bg-alabaster/40">
                        {recentNotifications.map((entry, index) => (
                          <li
                            key={`${entry.channel}-${entry.stage}-${entry.sentAt}-${index}`}
                            className="flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              {entry.channel.toLowerCase() === "sms" ? (
                                <MessageSquare
                                  size={16}
                                  strokeWidth={1.5}
                                  className="mt-0.5 shrink-0 text-coffee"
                                />
                              ) : (
                                <Mail
                                  size={16}
                                  strokeWidth={1.5}
                                  className="mt-0.5 shrink-0 text-coffee"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-medium text-espresso">
                                  {formatChannelLabel(entry.channel)} ·{" "}
                                  {entry.stage}
                                </p>
                                {entry.recipient && (
                                  <p className="truncate text-[11px] text-ink-secondary">
                                    {entry.recipient}
                                    {entry.provider
                                      ? ` via ${entry.provider}`
                                      : ""}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums sm:flex-col sm:items-end sm:gap-0.5">
                              <span
                                className={
                                  entry.status.toLowerCase() === "sent"
                                    ? "font-medium text-coffee"
                                    : entry.status.toLowerCase() === "failed"
                                      ? "font-medium text-red-700"
                                      : "text-ink-muted"
                                }
                              >
                                {formatDispatchStatus(entry.status)}
                              </span>
                              <span className="text-ink-muted">
                                {formatShortDateTime(entry.sentAt)}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
