"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Minus, Plus, Search, Check, X } from "lucide-react";
import { safeFetchJson } from "@/lib/http";
import type { SerializedProduct } from "@/lib/catalog-service";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<SerializedProduct[]>([]);
  const [filter, setFilter] = useState<"all" | "low" | "zero">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingRowKey, setSavingRowKey] = useState("");
  const [savingProductCode, setSavingProductCode] = useState("");
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [lastSavedKey, setLastSavedKey] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const initialFilter = params.get("filter");
    if (
      initialFilter === "all" ||
      initialFilter === "low" ||
      initialFilter === "zero"
    ) {
      setFilter(initialFilter);
    }
  }, []);

  const loadProducts = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError("");
    const result = await safeFetchJson<{
      products?: SerializedProduct[];
      error?: string;
    }>("/api/products");
    if (!result.ok) {
      setError(result.error || "Unable to load inventory.");
    } else {
      setProducts(result.data?.products || []);
    }
    if (!options?.silent) setLoading(false);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice("");
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function updateSizeStock(
    product: SerializedProduct,
    colorName: string,
    size: string,
    mutation: { mode: "set"; stock: number } | { mode: "delta"; delta: 1 | -1 },
    rowKey: string
  ) {
    if (savingProductCode === product.productCode) return;
    setSavingProductCode(product.productCode);
    setSavingRowKey(rowKey);
    setNotice("");
    setError("");

    const stockUpdatePayload =
      mutation.mode === "delta"
        ? { colorName, size, delta: mutation.delta }
        : {
            colorName,
            size,
            stock: Math.max(0, Math.min(10_000, Math.floor(mutation.stock))),
          };

    const result = await safeFetchJson<{
      product?: SerializedProduct;
      error?: string;
    }>(`/api/products/${product.slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stockUpdate: stockUpdatePayload,
      }),
    });

    if (!result.ok) {
      setError(
        result.error || `Could not update stock for ${product.productCode}.`
      );
    } else {
      setStockDrafts((prev) => {
        const next = { ...prev };
        delete next[rowKey];
        return next;
      });
      setLastSavedKey(rowKey);
      const updatedVariant = result.data?.product?.variants?.find(
        (v) =>
          v.colorName.trim().toLowerCase() === colorName.trim().toLowerCase()
      );
      const updatedSize = updatedVariant?.sizes?.find(
        (s) => s.size.trim().toLowerCase() === size.trim().toLowerCase()
      );
      if (typeof updatedSize?.stock === "number") {
        setNotice(
          `Updated ${product.productCode} (${colorName} · EU ${size}) to ${updatedSize.stock} pairs.`
        );
      } else if (mutation.mode === "delta") {
        setNotice(
          `Adjusted ${product.productCode} (${colorName} · EU ${size}) by ${mutation.delta > 0 ? "+1" : "-1"}.`
        );
      } else {
        const safeNext = Math.max(
          0,
          Math.min(10_000, Math.floor(mutation.stock))
        );
        setNotice(
          `Updated ${product.productCode} (${colorName} · EU ${size}) to ${safeNext} pairs.`
        );
      }
      await loadProducts({ silent: true });
    }
    setSavingProductCode("");
    setSavingRowKey("");
  }

  const rows = useMemo(
    () =>
      products.flatMap((product) =>
        product.variants.flatMap((variant) =>
          variant.sizes.map((sz) => ({
            product,
            colorName: variant.colorName,
            colorHex: variant.colorHex,
            size: sz.size,
            stock: sz.stock,
          }))
        )
      ),
    [products]
  );

  const lowCount = useMemo(
    () => rows.filter((r) => r.stock > 0 && r.stock <= 3).length,
    [rows]
  );
  const zeroCount = useMemo(
    () => rows.filter((r) => r.stock === 0).length,
    [rows]
  );

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === "zero" && r.stock !== 0) return false;
      if (filter === "low" && !(r.stock > 0 && r.stock <= 3)) return false;
      if (!q) return true;
      return (
        r.product.productCode.toLowerCase().includes(q) ||
        r.product.name.toLowerCase().includes(q) ||
        r.colorName.toLowerCase().includes(q) ||
        `eu ${r.size}`.includes(q) ||
        r.size.toLowerCase().includes(q)
      );
    });
  }, [rows, filter, searchQuery]);

  return (
    <div className="space-y-6 pb-20 sm:space-y-8">
      <div className="flex flex-col gap-2 border-b border-hairline pb-4 sm:flex-row sm:items-end sm:justify-between sm:pb-5">
        <div>
          <p className="text-xs text-ink-muted">Stock &amp; oversell protection</p>
          <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
            Inventory &amp; low-stock monitor
          </h1>
        </div>
        <p className="text-xs text-ink-muted tabular-nums">
          {rows.length} active size SKUs
        </p>
      </div>

      {/* Floating Feedback Toast (always visible when scrolled down) */}
      {(notice || error) && (
        <div className="fixed bottom-4 left-4 right-4 z-40 sm:left-auto sm:max-w-sm">
          {error ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-[4px] border border-red-300 bg-red-50 py-1.5 pl-3.5 pr-1.5 text-xs text-red-800"
            >
              <span className="py-1 leading-snug">{error}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] text-red-800 hover:bg-red-100/70 transition-colors duration-150 ${FOCUS_RING}`}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          ) : (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-[4px] border border-coffee/40 bg-studio py-1.5 pl-3.5 pr-1.5 text-xs text-espresso tabular-nums"
            >
              <span className="inline-flex items-start gap-2 py-1 leading-snug">
                <Check
                  size={16}
                  strokeWidth={1.5}
                  className="mt-0.5 shrink-0 text-coffee"
                />
                <span>{notice}</span>
              </span>
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => setNotice("")}
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] text-ink-muted hover:bg-alabaster hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search & Filter Controls */}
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
            placeholder="Search code, slipper, colorway, or EU size..."
            aria-label="Search inventory SKUs"
            className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster pl-9 pr-3 text-xs text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: "all", label: `All SKUs (${rows.length})` },
            { id: "low", label: `Low stock ≤ 3 (${lowCount})` },
            { id: "zero", label: `Out of stock (${zeroCount})` },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id as "all" | "low" | "zero")}
              className={`h-11 whitespace-nowrap rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 lg:h-9 ${FOCUS_RING} ${
                filter === btn.id
                  ? "border-espresso bg-espresso text-alabaster"
                  : "border-hairline bg-alabaster text-ink-secondary hover:border-espresso hover:text-espresso"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
        {loading ? (
          <p role="status" className="text-xs text-ink-muted">
            Loading inventory matrix...
          </p>
        ) : visibleRows.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">
              No SKUs match the selected filter and search.
            </p>
            {(filter !== "all" || searchQuery.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  setSearchQuery("");
                }}
                className={`h-11 rounded-[4px] border border-hairline bg-alabaster px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Inventory Cards */}
            <div className="space-y-3 md:hidden">
              {visibleRows.map((row) => {
                const key = `${row.product._id || row.product.productCode}-${row.colorName}-${row.size}`;
                const isRowDisabled =
                  savingProductCode === row.product.productCode;
                const isThisRowSaving = savingRowKey === key;
                const draftValue =
                  key in stockDrafts ? stockDrafts[key] : String(row.stock);
                const parsedDraft = Number.parseInt(draftValue, 10);
                const hasValidDraftChange =
                  key in stockDrafts &&
                  !Number.isNaN(parsedDraft) &&
                  parsedDraft >= 0 &&
                  parsedDraft !== row.stock;

                return (
                  <div
                    key={key}
                    className="space-y-3 rounded-[6px] border border-hairline bg-alabaster/40 p-3.5 text-xs tabular-nums"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase text-ink-muted">
                          {row.product.productCode}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-medium text-espresso">
                          {row.product.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-secondary">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              style={{ backgroundColor: row.colorHex }}
                              className="h-3 w-3 shrink-0 border border-hairline"
                            />
                            <span>{row.colorName}</span>
                          </span>
                          <span>·</span>
                          <span className="font-medium text-espresso">
                            EU {row.size}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {row.stock === 0 ? (
                          <span className="font-medium text-red-700">
                            Out of stock
                          </span>
                        ) : row.stock <= 3 ? (
                          <span className="font-medium text-coffee">
                            Low ({row.stock} left)
                          </span>
                        ) : (
                          <span className="text-ink-secondary">
                            Healthy ({row.stock})
                          </span>
                        )}
                        {lastSavedKey === key && !isThisRowSaving && (
                          <p className="mt-0.5 text-[11px] font-medium text-coffee">
                            Saved
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t border-hairline pt-3">
                      <button
                        type="button"
                        aria-label={`Decrease stock for ${row.product.name} ${row.colorName} EU ${row.size}`}
                        disabled={isRowDisabled || row.stock <= 0}
                        onClick={() =>
                          updateSizeStock(
                            row.product,
                            row.colorName,
                            row.size,
                            { mode: "delta", delta: -1 },
                            key
                          )
                        }
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-hairline bg-studio text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <Minus size={18} strokeWidth={1.5} />
                      </button>

                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Stock quantity for ${row.product.name} ${row.colorName} EU ${row.size}`}
                        disabled={isRowDisabled}
                        value={draftValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val !== "" && !/^\d*$/.test(val)) return;
                          setStockDrafts((prev) => ({
                            ...prev,
                            [key]: val,
                          }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && hasValidDraftChange) {
                            e.preventDefault();
                            updateSizeStock(
                              row.product,
                              row.colorName,
                              row.size,
                              { mode: "set", stock: parsedDraft },
                              key
                            );
                          } else if (e.key === "Escape") {
                            setStockDrafts((prev) => {
                              const next = { ...prev };
                              delete next[key];
                              return next;
                            });
                          }
                        }}
                        className={`h-11 min-w-0 flex-1 rounded-[4px] border border-hairline bg-studio px-3 text-center text-sm font-medium text-espresso tabular-nums focus:border-espresso disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                      />

                      <button
                        type="button"
                        aria-label={`Increase stock for ${row.product.name} ${row.colorName} EU ${row.size}`}
                        disabled={isRowDisabled}
                        onClick={() =>
                          updateSizeStock(
                            row.product,
                            row.colorName,
                            row.size,
                            { mode: "delta", delta: 1 },
                            key
                          )
                        }
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-hairline bg-studio text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                      >
                        <Plus size={18} strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        disabled={isRowDisabled || !hasValidDraftChange}
                        onClick={() => {
                          if (!hasValidDraftChange) return;
                          updateSizeStock(
                            row.product,
                            row.colorName,
                            row.size,
                            { mode: "set", stock: parsedDraft },
                            key
                          );
                        }}
                        className={`h-11 shrink-0 rounded-[4px] px-4 text-xs font-medium transition-colors duration-150 ${FOCUS_RING} ${
                          hasValidDraftChange
                            ? "bg-espresso text-alabaster hover:bg-coffee disabled:opacity-50"
                            : "cursor-not-allowed border border-hairline bg-studio text-ink-muted opacity-50"
                        }`}
                      >
                        {isThisRowSaving ? "Saving" : "Save"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Inventory Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-hairline text-ink-muted">
                    <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                      Code
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                      Slipper
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                      Colorway
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                      EU size
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-4 font-medium">
                      Status
                    </th>
                    <th className="whitespace-nowrap py-2.5 text-right font-medium">
                      Adjust stock
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {visibleRows.map((row) => {
                    const key = `${row.product._id || row.product.productCode}-${row.colorName}-${row.size}`;
                    const isRowDisabled =
                      savingProductCode === row.product.productCode;
                    const isThisRowSaving = savingRowKey === key;
                    const draftValue =
                      key in stockDrafts ? stockDrafts[key] : String(row.stock);
                    const parsedDraft = Number.parseInt(draftValue, 10);
                    const hasValidDraftChange =
                      key in stockDrafts &&
                      !Number.isNaN(parsedDraft) &&
                      parsedDraft >= 0 &&
                      parsedDraft !== row.stock;

                    return (
                      <tr key={key} className="hover:bg-alabaster">
                        <td className="whitespace-nowrap py-3 pr-4 font-medium uppercase text-espresso">
                          {row.product.productCode}
                        </td>
                        <td className="py-3 pr-4 text-espresso">
                          {row.product.name}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-ink-secondary">
                          <span className="inline-flex items-center gap-2">
                            <span
                              style={{ backgroundColor: row.colorHex }}
                              className="h-3 w-3 shrink-0 border border-hairline"
                            />
                            {row.colorName}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-espresso">
                          EU {row.size}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4">
                          <div className="flex items-center gap-2">
                            {row.stock === 0 ? (
                              <span className="font-medium text-red-700">
                                Out of stock
                              </span>
                            ) : row.stock <= 3 ? (
                              <span className="font-medium text-coffee">
                                Low ({row.stock} left)
                              </span>
                            ) : (
                              <span className="text-ink-secondary">
                                Healthy ({row.stock})
                              </span>
                            )}
                            {lastSavedKey === key && !isThisRowSaving && (
                              <span className="text-[11px] font-medium text-coffee">
                                Saved
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Decrease stock for ${row.product.name} ${row.colorName} EU ${row.size}`}
                              disabled={isRowDisabled || row.stock <= 0}
                              onClick={() =>
                                updateSizeStock(
                                  row.product,
                                  row.colorName,
                                  row.size,
                                  { mode: "delta", delta: -1 },
                                  key
                                )
                              }
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 lg:h-8 lg:w-8 ${FOCUS_RING}`}
                            >
                              <Minus size={16} strokeWidth={1.5} />
                            </button>

                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Stock quantity for ${row.product.name} ${row.colorName} EU ${row.size}`}
                              disabled={isRowDisabled}
                              value={draftValue}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val !== "" && !/^\d*$/.test(val)) return;
                                setStockDrafts((prev) => ({
                                  ...prev,
                                  [key]: val,
                                }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && hasValidDraftChange) {
                                  e.preventDefault();
                                  updateSizeStock(
                                    row.product,
                                    row.colorName,
                                    row.size,
                                    { mode: "set", stock: parsedDraft },
                                    key
                                  );
                                } else if (e.key === "Escape") {
                                  setStockDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[key];
                                    return next;
                                  });
                                }
                              }}
                              className={`h-11 w-14 rounded-[4px] border border-hairline bg-alabaster px-2 text-center text-xs font-medium text-espresso tabular-nums focus:border-espresso disabled:cursor-not-allowed disabled:opacity-40 lg:h-8 ${FOCUS_RING}`}
                            />

                            <button
                              type="button"
                              aria-label={`Increase stock for ${row.product.name} ${row.colorName} EU ${row.size}`}
                              disabled={isRowDisabled}
                              onClick={() =>
                                updateSizeStock(
                                  row.product,
                                  row.colorName,
                                  row.size,
                                  { mode: "delta", delta: 1 },
                                  key
                                )
                              }
                              className={`inline-flex h-11 w-11 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 lg:h-8 lg:w-8 ${FOCUS_RING}`}
                            >
                              <Plus size={16} strokeWidth={1.5} />
                            </button>

                            <button
                              type="button"
                              disabled={isRowDisabled || !hasValidDraftChange}
                              onClick={() => {
                                if (!hasValidDraftChange) return;
                                updateSizeStock(
                                  row.product,
                                  row.colorName,
                                  row.size,
                                  { mode: "set", stock: parsedDraft },
                                  key
                                );
                              }}
                              className={`h-11 w-16 rounded-[4px] px-2.5 text-[11px] font-medium transition-colors duration-150 lg:h-8 ${FOCUS_RING} ${
                                hasValidDraftChange
                                  ? "bg-espresso text-alabaster hover:bg-coffee disabled:opacity-50"
                                  : "cursor-not-allowed border border-hairline bg-alabaster text-ink-muted opacity-50"
                              }`}
                            >
                              {isThisRowSaving ? "Saving" : "Save"}
                            </button>
                          </div>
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
    </div>
  );
}
