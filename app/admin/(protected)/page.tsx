"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { formatGHS } from "@/lib/currency";

interface SystemStatusResponse {
  mongodb: boolean;
  clerk: boolean;
  paystack: boolean;
  cloudinary: boolean;
  email: boolean;
  sms: boolean;
  dhlWebhook: boolean;
  speedafWebhook: boolean;
}

const SYSTEM_SERVICES: {
  key: keyof SystemStatusResponse;
  label: string;
  readyText: string;
  notReadyText: string;
}[] = [
  {
    key: "mongodb",
    label: "Database",
    readyText: "Connected",
    notReadyText: "Not connected",
  },
  {
    key: "email",
    label: "Email receipts",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "sms",
    label: "SMS alerts",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "paystack",
    label: "Payments",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "cloudinary",
    label: "Image uploads",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "clerk",
    label: "Admin sign-in",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "dhlWebhook",
    label: "DHL tracking updates",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
  {
    key: "speedafWebhook",
    label: "Speedaf tracking updates",
    readyText: "Ready",
    notReadyText: "Not configured",
  },
];

interface AdminStatsResponse {
  metrics: {
    dailyRevenueGHS: number;
    monthlyRevenueGHS: number;
    totalRevenueGHS: number;
    totalOrders: number;
    paidOrdersCount: number;
    pendingOrdersCount: number;
    totalProducts: number;
    totalUnitsInStock: number;
    lowStockCount: number;
    outOfStockCount: number;
    openReturnsCount: number;
  };
  bestSellers: {
    productCode: string;
    name: string;
    unitsSold: number;
    revenueGHS: number;
  }[];
  dailySeries: { label: string; revenueGHS: number }[];
  recentOrders: {
    orderNumber: string;
    customer: { fullName: string };
    courier: string;
    pricing: { totalGHS: number };
    payment: { status: string };
    oversoldRefundRequired?: boolean;
    createdAt: string;
  }[];
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

const MONTH_ABBR_TO_NUM: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function formatCompactDateLabel(label: string): string {
  const match = /^(\d{1,2})\s+([A-Za-z]{3})/.exec(label.trim());
  if (!match) return label;
  const day = match[1].padStart(2, "0");
  const monthNum = MONTH_ABBR_TO_NUM[match[2].toLowerCase()];
  return monthNum ? `${day}/${monthNum}` : day;
}

export default function AdminOverviewPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminStatsResponse | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatusResponse | null>(
    null
  );
  const [statusLoading, setStatusLoading] = useState(true);
  const [healthOpen, setHealthOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function loadStats() {
      try {
        const res = await fetch("/api/admin/stats", {
          signal: controller.signal,
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(body.error || "Unable to load sales metrics.");
        } else {
          setData(body);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setError("Could not connect to sales reporting service.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    async function loadSystemStatus() {
      try {
        const res = await fetch("/api/admin/status", {
          signal: controller.signal,
        });
        if (res.ok) {
          const body = (await res.json()) as SystemStatusResponse;
          setSystemStatus(body);
        }
      } catch {
        // quiet degradation if status check fails
      } finally {
        if (!controller.signal.aborted) setStatusLoading(false);
      }
    }

    loadStats();
    loadSystemStatus();
    return () => controller.abort();
  }, []);

  function formatCompactValue(value: number) {
    if (value <= 0) return "—";
    if (value >= 1000) {
      return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(value);
  }

  const actualPeak = data
    ? Math.max(...data.dailySeries.map((d) => d.revenueGHS), 0)
    : 0;
  const scaleMax = Math.max(actualPeak, 1);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col gap-2 border-b border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5">
        <div>
          <p className="text-xs text-ink-muted">Sales reports &amp; operations</p>
          <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
            SLIDESOL overview
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {data && (
            <Link
              href="/admin/returns"
              className={`inline-flex min-h-11 items-center gap-1 rounded-[4px] font-medium tabular-nums transition-colors duration-150 hover:underline lg:min-h-0 ${
                data.metrics.openReturnsCount > 0
                  ? "text-coffee"
                  : "text-ink-secondary"
              } ${FOCUS_RING}`}
            >
              <span>
                {data.metrics.openReturnsCount} open{" "}
                {data.metrics.openReturnsCount === 1 ? "return" : "returns"}
              </span>
              <ArrowUpRight size={16} strokeWidth={1.5} />
            </Link>
          )}
          <p className="text-ink-muted tabular-nums">
            All revenue reported in base GHS
          </p>
        </div>
      </div>

      {loading ? (
        <div
          role="status"
          className="rounded-[6px] border border-hairline bg-studio p-6 text-xs text-ink-muted"
        >
          Loading sales report...
        </div>
      ) : error || !data ? (
        <div
          role="alert"
          className="rounded-[4px] border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          {error ||
            "No sales data available. Verify your database connection and try again."}
        </div>
      ) : (
        <>
          {/* 4 Compact Stat Cards — Numbers Only */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-5">
              <p className="text-[11px] text-ink-muted sm:text-xs">
                Today&apos;s revenue
              </p>
              <p className="mt-1.5 truncate text-lg font-medium text-espresso tabular-nums sm:mt-2 sm:text-2xl">
                {formatGHS(data.metrics.dailyRevenueGHS)}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-ink-secondary tabular-nums sm:mt-1.5 sm:text-xs">
                {data.metrics.paidOrdersCount} paid orders total
              </p>
            </div>

            <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-5">
              <p className="text-[11px] text-ink-muted sm:text-xs">
                Monthly revenue
              </p>
              <p className="mt-1.5 truncate text-lg font-medium text-espresso tabular-nums sm:mt-2 sm:text-2xl">
                {formatGHS(data.metrics.monthlyRevenueGHS)}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-ink-secondary tabular-nums sm:mt-1.5 sm:text-xs">
                Pending payment: {data.metrics.pendingOrdersCount}
              </p>
            </div>

            <Link
              href="/admin/orders"
              className={`group block min-w-0 rounded-[6px] border border-hairline bg-studio p-4 transition-colors duration-150 hover:border-espresso sm:p-5 ${FOCUS_RING}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-ink-muted sm:text-xs">
                  Total revenue
                </p>
                <ArrowUpRight
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-ink-muted transition-colors duration-150 group-hover:text-espresso"
                />
              </div>
              <p className="mt-1.5 truncate text-lg font-medium text-espresso tabular-nums sm:mt-2 sm:text-2xl">
                {formatGHS(data.metrics.totalRevenueGHS)}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-ink-secondary tabular-nums sm:mt-1.5 sm:text-xs">
                {data.metrics.totalOrders} total orders
              </p>
            </Link>

            <Link
              href={
                data.metrics.lowStockCount === 0 &&
                data.metrics.outOfStockCount > 0
                  ? "/admin/inventory?filter=zero"
                  : data.metrics.lowStockCount + data.metrics.outOfStockCount >
                      0
                    ? "/admin/inventory?filter=low"
                    : "/admin/inventory"
              }
              className={`group block min-w-0 rounded-[6px] border border-hairline bg-studio p-4 transition-colors duration-150 hover:border-espresso sm:p-5 ${FOCUS_RING}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] text-ink-muted sm:text-xs">
                  Low &amp; zero stock SKUs
                </p>
                <ArrowUpRight
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-ink-muted transition-colors duration-150 group-hover:text-espresso"
                />
              </div>
              <p className="mt-1.5 truncate text-lg font-medium text-espresso tabular-nums sm:mt-2 sm:text-2xl">
                {data.metrics.lowStockCount + data.metrics.outOfStockCount}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-ink-secondary tabular-nums sm:mt-1.5 sm:text-xs">
                {data.metrics.totalUnitsInStock} total pairs in stock
              </p>
            </Link>
          </div>

          {/* Main Chart (2/3) + Ranked Best-Selling Slippers List (1/3) */}
          <div className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-12">
            <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6 xl:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-hairline pb-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-medium text-espresso">
                    7-day paid revenue (GHS)
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Verified Paystack settlements
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-coffee tabular-nums">
                  Peak: {formatGHS(actualPeak)}
                </span>
              </div>

              <div className="mt-5 pb-1 sm:mt-6">
                <div className="flex h-56 w-full min-w-0 items-end gap-1 pt-4 sm:h-60 sm:gap-3">
                  {data.dailySeries.map((point, idx) => {
                    const pct =
                      point.revenueGHS <= 0
                        ? 4
                        : Math.max(
                            4,
                            Math.round((point.revenueGHS / scaleMax) * 100)
                          );
                    const isToday = idx === data.dailySeries.length - 1;
                    return (
                      <div
                        key={point.label}
                        title={`${point.label}: ${formatGHS(point.revenueGHS)}`}
                        className="flex min-w-0 flex-1 flex-col items-center gap-1.5 sm:gap-2"
                      >
                        <span className="max-w-full truncate text-[10px] text-ink-muted tabular-nums sm:text-[11px]">
                          <span className="sm:hidden">
                            {formatCompactValue(point.revenueGHS)}
                          </span>
                          <span className="hidden sm:inline">
                            {point.revenueGHS > 0
                              ? point.revenueGHS.toLocaleString("en-US")
                              : "—"}
                          </span>
                        </span>
                        <div className="flex h-40 w-full items-end border-b border-hairline sm:h-44">
                          <div
                            style={{ height: `${pct}%` }}
                            className={`w-full rounded-t-[2px] transition-opacity duration-150 ${
                              isToday ? "bg-coffee" : "bg-beige"
                            }`}
                          />
                        </div>
                        <span className="max-w-full whitespace-nowrap text-[10px] text-ink-secondary tabular-nums sm:text-[11px]">
                          <span className="sm:hidden">
                            {formatCompactDateLabel(point.label)}
                          </span>
                          <span className="hidden sm:inline">
                            {point.label}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6 xl:col-span-4">
              <div className="flex items-center justify-between gap-2 border-b border-hairline pb-4">
                <h2 className="text-sm font-medium text-espresso">
                  Best-selling slippers
                </h2>
                <Link
                  href="/admin/products"
                  className={`inline-flex min-h-11 shrink-0 items-center rounded-[2px] text-xs text-coffee hover:underline lg:min-h-0 ${FOCUS_RING}`}
                >
                  Manage
                </Link>
              </div>

              {data.bestSellers.length === 0 ? (
                <p className="mt-6 text-xs text-ink-muted">
                  No paid sales recorded yet.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-hairline sm:mt-4">
                  {data.bestSellers.map((item) => (
                    <li
                      key={item.productCode}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase text-ink-muted tabular-nums">
                          {item.productCode}
                        </p>
                        <p className="truncate text-sm text-espresso">
                          {item.name}
                        </p>
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-right tabular-nums">
                        <p className="text-xs font-medium text-espresso">
                          {item.unitsSold} pairs
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {formatGHS(item.revenueGHS)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Recent Orders Table */}
          <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-4">
              <h2 className="text-sm font-medium text-espresso">
                Recent orders
              </h2>
              <Link
                href="/admin/orders"
                className={`inline-flex min-h-11 items-center rounded-[2px] text-xs text-coffee hover:underline lg:min-h-0 ${FOCUS_RING}`}
              >
                View all orders
              </Link>
            </div>

            {data.recentOrders.length === 0 ? (
              <p className="mt-4 text-xs text-ink-muted">
                No recent orders recorded yet.
              </p>
            ) : (
              <>
                {/* Mobile Stacked Recent Order Cards */}
                <div className="mt-4 space-y-2.5 md:hidden">
                  {data.recentOrders.map((ord) => {
                    const orderHref = `/admin/orders?order=${encodeURIComponent(ord.orderNumber)}`;
                    const isReversedOrDisputed =
                      ord.payment.status === "Reversed" ||
                      ord.payment.status === "Disputed";
                    return (
                      <Link
                        key={ord.orderNumber}
                        href={orderHref}
                        className={`block rounded-[6px] border border-hairline bg-alabaster/40 p-3.5 text-xs tabular-nums transition-colors duration-150 hover:border-espresso ${FOCUS_RING}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium uppercase text-espresso">
                            {ord.orderNumber}
                          </span>
                          <span className="shrink-0 font-medium text-espresso">
                            {formatGHS(ord.pricing.totalGHS)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm text-espresso">
                          {ord.customer.fullName}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-ink-secondary">
                            {ord.courier} ·{" "}
                            {new Date(ord.createdAt).toLocaleDateString(
                              "en-GB",
                              {
                                day: "2-digit",
                                month: "short",
                              }
                            )}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={
                                ord.payment.status === "Paid"
                                  ? "font-medium text-coffee"
                                  : ord.payment.status === "Failed" ||
                                      isReversedOrDisputed
                                    ? "font-medium text-red-700"
                                    : "text-ink-muted"
                              }
                            >
                              {ord.payment.status}
                            </span>
                            {ord.oversoldRefundRequired && (
                              <span className="rounded-[3px] border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-800">
                                Oversold
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* Desktop Recent Orders Table */}
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[560px] text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-hairline text-ink-muted">
                        <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                          Order
                        </th>
                        <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                          Client
                        </th>
                        <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                          Courier
                        </th>
                        <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                          Payment
                        </th>
                        <th className="whitespace-nowrap py-2.5 pr-4 text-right font-medium">
                          Total
                        </th>
                        <th className="whitespace-nowrap py-2.5 text-right font-medium">
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {data.recentOrders.map((ord) => {
                        const orderHref = `/admin/orders?order=${encodeURIComponent(ord.orderNumber)}`;
                        const isReversedOrDisputed =
                          ord.payment.status === "Reversed" ||
                          ord.payment.status === "Disputed";
                        return (
                          <tr
                            key={ord.orderNumber}
                            onClick={() => router.push(orderHref)}
                            className="cursor-pointer transition-colors duration-150 hover:bg-alabaster"
                          >
                            <td className="whitespace-nowrap py-3 pr-4 font-medium uppercase text-espresso">
                              <Link
                                href={orderHref}
                                onClick={(e) => e.stopPropagation()}
                                className={`rounded-[2px] text-espresso underline-offset-2 hover:text-coffee hover:underline ${FOCUS_RING}`}
                              >
                                {ord.orderNumber}
                              </Link>
                            </td>
                            <td className="py-3 pr-4 text-ink-secondary">
                              {ord.customer.fullName}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-ink-secondary">
                              {ord.courier}
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4">
                              <div className="inline-flex items-center gap-1.5">
                                <span
                                  className={
                                    ord.payment.status === "Paid"
                                      ? "font-medium text-coffee"
                                      : ord.payment.status === "Failed" ||
                                          isReversedOrDisputed
                                        ? "font-medium text-red-700"
                                        : "text-ink-muted"
                                  }
                                >
                                  {ord.payment.status}
                                </span>
                                {ord.oversoldRefundRequired && (
                                  <span className="rounded-[3px] border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-800">
                                    Oversold
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap py-3 pr-4 text-right font-medium text-espresso">
                              {formatGHS(ord.pricing.totalGHS)}
                            </td>
                            <td className="whitespace-nowrap py-3 text-right text-ink-muted">
                              {new Date(ord.createdAt).toLocaleDateString(
                                "en-GB",
                                {
                                  day: "2-digit",
                                  month: "short",
                                }
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Collapsible System Health Panel */}
      <div className="min-w-0 rounded-[6px] border border-hairline bg-studio">
        <button
          type="button"
          aria-expanded={healthOpen}
          onClick={() => setHealthOpen((prev) => !prev)}
          className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-alabaster/60 sm:px-6 sm:py-4 ${FOCUS_RING}`}
        >
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-espresso">System health</h2>
            <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
              {statusLoading
                ? "Checking store services..."
                : systemStatus
                  ? `${SYSTEM_SERVICES.filter((s) => systemStatus[s.key]).length} of ${SYSTEM_SERVICES.length} services ready`
                  : "Service status unavailable"}
            </p>
          </div>
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-ink-secondary">
            {healthOpen ? (
              <ChevronUp size={16} strokeWidth={1.5} />
            ) : (
              <ChevronDown size={16} strokeWidth={1.5} />
            )}
          </span>
        </button>

        {healthOpen && (
          <div className="border-t border-hairline p-4 sm:p-6">
            {statusLoading ? (
              <p role="status" className="text-xs text-ink-muted">
                Checking store services...
              </p>
            ) : !systemStatus ? (
              <p className="text-xs text-ink-muted">
                Unable to inspect service status.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-4">
                {SYSTEM_SERVICES.map((svc) => {
                  const ready = Boolean(systemStatus[svc.key]);
                  const statusText = ready ? svc.readyText : svc.notReadyText;
                  return (
                    <div
                      key={svc.key}
                      className="flex min-w-0 items-center justify-between gap-2.5 rounded-[4px] border border-hairline bg-alabaster/60 px-3.5 py-3"
                    >
                      <p className="min-w-0 text-xs text-espresso">
                        <span className="font-medium">{svc.label}:</span>{" "}
                        <span
                          className={
                            ready
                              ? "font-medium text-coffee"
                              : "text-ink-muted"
                          }
                        >
                          {statusText}
                        </span>
                      </p>
                      {ready ? (
                        <CheckCircle2
                          size={16}
                          strokeWidth={1.5}
                          aria-label={`${svc.label}: ${statusText}`}
                          className="shrink-0 text-coffee"
                        />
                      ) : (
                        <AlertCircle
                          size={16}
                          strokeWidth={1.5}
                          aria-label={`${svc.label}: ${statusText}`}
                          className="shrink-0 text-ink-muted"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
