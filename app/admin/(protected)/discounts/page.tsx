"use client";

import React, { useEffect, useState, useCallback } from "react";

interface DiscountItem {
  _id: string;
  code: string;
  discountPercent: number;
  isBirthdayCode: boolean;
  expiresAt: string;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

function getDefaultExpiryDate(): string {
  const future = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  return future.toISOString().slice(0, 10);
}

export default function AdminDiscountsPage() {
  const [discounts, setDiscounts] = useState<DiscountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [discountPercentDraft, setDiscountPercentDraft] = useState("10");
  const [usageLimitDraft, setUsageLimitDraft] = useState("100");
  const [expiresAt, setExpiresAt] = useState(getDefaultExpiryDate);
  const [isBirthdayCode, setIsBirthdayCode] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadDiscounts = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/discounts");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load promotion codes.");
      } else {
        setDiscounts(data.discounts || []);
      }
    } catch {
      setError("Network error while loading promotion codes.");
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscounts();
  }, [loadDiscounts]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    const parsedDiscount = Number.parseInt(discountPercentDraft, 10);
    const parsedLimit = Number.parseInt(usageLimitDraft, 10);

    if (
      Number.isNaN(parsedDiscount) ||
      parsedDiscount < 1 ||
      parsedDiscount > 90
    ) {
      setError("Enter a discount percentage between 1% and 90%.");
      return;
    }

    if (Number.isNaN(parsedLimit) || parsedLimit < 1) {
      setError("Enter a usage limit of at least 1.");
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch("/api/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          discountPercent: parsedDiscount,
          usageLimit: parsedLimit,
          expiresAt,
          isBirthdayCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create discount code.");
      } else {
        setCode("");
        setMessage(`Code ${data.discount.code} created.`);
        await loadDiscounts({ silent: true });
      }
    } catch {
      setError("Network error while creating discount code.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: DiscountItem) {
    if (togglingId) return;
    setTogglingId(item._id);
    setError("");
    setMessage("");
    const nextActive = !item.isActive;
    try {
      const res = await fetch("/api/discounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item._id, isActive: nextActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not update discount status.");
      } else {
        setMessage(
          `Code ${item.code} ${nextActive ? "activated" : "paused"}.`
        );
        await loadDiscounts({ silent: true });
      }
    } catch {
      setError("Network error while updating discount status.");
    } finally {
      setTogglingId(null);
    }
  }

  const nowMs = Date.now();

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="border-b border-hairline pb-4 sm:pb-5">
        <p className="text-xs text-ink-muted">Marketing &amp; promotions</p>
        <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
          Discounts &amp; birthday codes
        </h1>
      </div>

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6"
      >
        <h2 className="text-sm font-medium text-espresso">
          Create promotion code
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <label
              htmlFor="discount-code"
              className="mb-1 block text-xs text-ink-muted"
            >
              Code
            </label>
            <input
              id="discount-code"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="HARMATTAN15"
              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm uppercase tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
            />
          </div>
          <div>
            <label
              htmlFor="discount-percent"
              className="mb-1 block text-xs text-ink-muted"
            >
              Discount (%)
            </label>
            <input
              id="discount-percent"
              type="text"
              inputMode="numeric"
              required
              value={discountPercentDraft}
              onChange={(e) => {
                const v = e.target.value;
                if (v !== "" && !/^\d*$/.test(v)) return;
                setDiscountPercentDraft(v);
              }}
              onBlur={() => {
                const parsed = Number.parseInt(discountPercentDraft, 10);
                if (!Number.isNaN(parsed)) {
                  setDiscountPercentDraft(
                    String(Math.min(90, Math.max(1, parsed)))
                  );
                }
              }}
              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
            />
          </div>
          <div>
            <label
              htmlFor="discount-limit"
              className="mb-1 block text-xs text-ink-muted"
            >
              Usage limit
            </label>
            <input
              id="discount-limit"
              type="text"
              inputMode="numeric"
              required
              value={usageLimitDraft}
              onChange={(e) => {
                const v = e.target.value;
                if (v !== "" && !/^\d*$/.test(v)) return;
                setUsageLimitDraft(v);
              }}
              onBlur={() => {
                const parsed = Number.parseInt(usageLimitDraft, 10);
                if (!Number.isNaN(parsed)) {
                  setUsageLimitDraft(String(Math.max(1, parsed)));
                }
              }}
              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
            />
          </div>
          <div>
            <label
              htmlFor="discount-expires"
              className="mb-1 block text-xs text-ink-muted"
            >
              Expires on
            </label>
            <input
              id="discount-expires"
              type="date"
              required
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
            />
          </div>
        </div>

        <label
          htmlFor="discount-birthday"
          className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-ink-secondary lg:min-h-9"
        >
          <input
            id="discount-birthday"
            type="checkbox"
            checked={isBirthdayCode}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsBirthdayCode(checked);
              if (checked) {
                setDiscountPercentDraft("10");
              }
            }}
            className={`h-4 w-4 shrink-0 accent-coffee ${FOCUS_RING}`}
          />
          <span>Mark as 10% birthday promotion code (signed-in customers)</span>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            {error}
          </div>
        )}
        {message && (
          <p role="status" className="text-xs text-coffee tabular-nums">
            {message}
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className={`h-11 w-full rounded-[4px] bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 sm:w-auto lg:h-10 ${FOCUS_RING}`}
          >
            {saving ? "Creating..." : "Create code"}
          </button>
        </div>
      </form>

      <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-4">
          <h2 className="text-sm font-medium text-espresso tabular-nums">
            Promotion codes ({discounts.length})
          </h2>
        </div>

        {loading ? (
          <p role="status" className="py-6 text-xs text-ink-muted">
            Loading promotion codes...
          </p>
        ) : discounts.length === 0 ? (
          <p className="py-6 text-xs text-ink-muted">
            No promotion codes created yet.
          </p>
        ) : (
          <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[600px] text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline text-ink-muted">
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    Code
                  </th>
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    Discount
                  </th>
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    Type
                  </th>
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    Redemptions
                  </th>
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    Expires
                  </th>
                  <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                    State
                  </th>
                  <th className="whitespace-nowrap py-2.5 text-right font-medium">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {discounts.map((item) => {
                  const expiryMs = new Date(item.expiresAt).getTime();
                  const isExpired =
                    !Number.isNaN(expiryMs) && expiryMs < nowMs;
                  const isExhausted = item.usedCount >= item.usageLimit;
                  const effectiveState = !item.isActive
                    ? "Paused"
                    : isExpired
                      ? "Expired"
                      : isExhausted
                        ? "Limit reached"
                        : "Active";

                  return (
                    <tr key={item._id} className="hover:bg-alabaster">
                      <td className="whitespace-nowrap py-3 pr-4 font-medium uppercase text-espresso">
                        {item.code}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-espresso">
                        {item.discountPercent}%
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-ink-secondary">
                        {item.isBirthdayCode ? "Birthday" : "Campaign"}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-ink-secondary">
                        {item.usedCount} / {item.usageLimit}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-ink-muted">
                        {new Date(item.expiresAt).toLocaleDateString("en-GB", {
                          timeZone: "UTC",
                        })}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        <span
                          className={
                            effectiveState === "Active"
                              ? "font-medium text-coffee"
                              : effectiveState === "Expired" ||
                                  effectiveState === "Limit reached"
                                ? "font-medium text-red-700"
                                : "text-ink-muted"
                          }
                        >
                          {effectiveState}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <button
                          type="button"
                          aria-pressed={item.isActive}
                          disabled={togglingId === item._id}
                          onClick={() => toggleActive(item)}
                          className={`h-11 rounded-[4px] border px-3 text-xs font-medium transition-colors duration-150 disabled:opacity-50 lg:h-9 ${FOCUS_RING} ${
                            item.isActive
                              ? "border-hairline bg-alabaster text-espresso hover:border-espresso"
                              : "border-coffee bg-studio text-coffee hover:bg-beige/50"
                          }`}
                        >
                          {togglingId === item._id
                            ? "Updating..."
                            : item.isActive
                              ? "Pause"
                              : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
