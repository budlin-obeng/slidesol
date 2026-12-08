"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Minus, Plus, Search, Check, X } from "lucide-react";
import type { SerializedProduct } from "@/lib/catalog-service";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

export default function AdminInventoryPage() {
  const [products, setProducts] = useState<SerializedProduct[]>([]);
  const [catalogSource, setCatalogSource] = useState<"mongodb" | "fallback">(
    "mongodb"
  );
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
    try {
      const res = await fetch("/api/products");
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to load inventory.");
      } else {
        setProducts(data.products || []);
        setCatalogSource(data.source === "fallback" ? "fallback" : "mongodb");
      }
    } catch {
      setError("Network error while loading inventory.");
    } finally {
      if (!options?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function updateSizeStock(
    product: SerializedProduct,
    colorName: string,
    size: string,
    mutation: { mode: "set"; stock: number } | { mode: "delta"; delta: 1 | -1 },
    rowKey: string
  ) {
    if (catalogSource !== "mongodb") return;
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

    try {
      const res = await fetch(`/api/products/${product.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stockUpdate: stockUpdatePayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.error || `Could not update stock for ${product.productCode}.`
        );
      } else {
        setStockDrafts((prev) => {
          const next = { ...prev };
          delete next[rowKey];
          return next;
        });
        setLastSavedKey(rowKey);
        const updatedVariant = data.product?.variants?.find(
          (v: { colorName: string }) =>
            v.colorName.trim().toLowerCase() === colorName.trim().toLowerCase()
        );
        const updatedSize = updatedVariant?.sizes?.find(
          (s: { size: string }) =>
            s.size.trim().toLowerCase() === size.trim().toLowerCase()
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
    } catch {
      setError(`Network error while updating ${product.productCode}.`);
    } finally {
      setSavingProductCode("");
      setSavingRowKey("");
    }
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
    <div className="space-y-6 sm:space-y-8">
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

      {/* Sample Fallback Preview Notice */}
      {!loading && catalogSource !== "mongodb" && (
        <div
          role="status"
          className="rounded-[6px] border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <p className="font-medium">
            Showing sample preview inventory (no live MongoDB products yet)
          </p>
          <p className="mt-0.5 text-amber-800">
            Stock adjustments are disabled on sample preview items. Add your
            first live slipper in the Products manager to manage real-time
            inventory.
          </p>
        </div>
      )}

      {/* Floating Feedback Toast (always visible when scrolled down) */}
      {(notice || error) && (
        <div className="fixed bottom-4 right-4 z-40 max-w-sm">
          {error ? (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              <span>{error}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
                className={`shrink-0 rounded-[2px] text-red-800 hover:opacity-75 ${FOCUS_RING}`}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          ) : (
            <div
              role="status"
              className="flex items-start justify-between gap-3 rounded-[4px] border border-coffee/40 bg-studio px-3.5 py-2.5 text-xs text-espresso tabular-nums"
            >
              <span className="inline-flex items-start gap-2">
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
                className={`shrink-0 rounded-[2px] text-ink-muted hover:text-espresso ${FOCUS_RING}`}
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-3 rounded-[6px] border border-hairline bg-studio p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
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
            className={`h-10 w-full rounded-[4px] border border-hairline bg-alabaster pl-9 pr-3 text-xs text-espresso focus:border-espresso ${FOCUS_RING}`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: `All SKUs (${rows.length})` },
            { id: "low", label: `Low stock ≤ 3 (${lowCount})` },
            { id: "zero", label: `Out of stock (${zeroCount})` },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id as "all" | "low" | "zero")}
              className={`h-9 whitespace-nowrap rounded-[4px] border px-3 text-xs font-medium tabular-nums transition-colors duration-150 ${FOCUS_RING} ${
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
                className={`h-9 rounded-[4px] border border-hairline bg-alabaster px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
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
                  const isFallbackItem = catalogSource !== "mongodb";
                  const isProductSaving =
                    savingProductCode === row.product.productCode;
                  const isRowDisabled = isFallbackItem || isProductSaving;
                  const isThisRowSaving = savingRowKey === key;
                  const draftValue =
                    key in stockDrafts ? stockDrafts[key] : String(row.stock);
                  const parsedDraft = Number.parseInt(draftValue, 10);
                  const hasValidDraftChange =
                    !isFallbackItem &&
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
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:w-8 ${FOCUS_RING}`}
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
                            className={`h-9 w-14 rounded-[4px] border border-hairline bg-alabaster px-2 text-center text-xs font-medium text-espresso tabular-nums focus:border-espresso disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 ${FOCUS_RING}`}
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
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-espresso hover:border-espresso transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 sm:h-8 sm:w-8 ${FOCUS_RING}`}
                          >
                            <Plus size={16} strokeWidth={1.5} />
                          </button>

                          {hasValidDraftChange && (
                            <button
                              type="button"
                              disabled={isRowDisabled}
                              onClick={() =>
                                updateSizeStock(
                                  row.product,
                                  row.colorName,
                                  row.size,
                                  { mode: "set", stock: parsedDraft },
                                  key
                                )
                              }
                              className={`h-9 rounded-[4px] bg-espresso px-2.5 text-[11px] font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-50 sm:h-8 ${FOCUS_RING}`}
                            >
                              {isThisRowSaving ? "Saving..." : "Save"}
                            </button>
                          )}
                        </div>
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
