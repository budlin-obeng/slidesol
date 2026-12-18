"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/storefront/ProductCard";
import { useDialogAccessibility } from "@/components/storefront/useDialogAccessibility";
import { useStore } from "@/components/providers/StoreProvider";
import { formatMoney } from "@/lib/currency";
import type { SerializedProduct } from "@/lib/catalog-service";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface CatalogClientProps {
  initialProducts: SerializedProduct[];
  title: string;
  subtitle: string;
}

const ALL_SIZES = ["37", "38", "39", "40", "41", "42", "43", "44", "45"];

export function CatalogClient({ initialProducts, title, subtitle }: CatalogClientProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const { currency, footProfile } = useStore();
  const savedEu = footProfile?.recommendedEu?.trim() || "";

  const catalogMaxPriceGHS = useMemo(() => {
    const highest = initialProducts.reduce(
      (max, p) => (Number.isFinite(p.priceGHS) && p.priceGHS > max ? p.priceGHS : max),
      1200
    );
    return Math.max(1200, Math.ceil(highest / 20) * 20);
  }, [initialProducts]);

  const catalogMinPriceGHS = useMemo(() => {
    if (initialProducts.length === 0) return 200;
    const lowest = initialProducts.reduce(
      (min, p) => (Number.isFinite(p.priceGHS) && p.priceGHS < min ? p.priceGHS : min),
      500
    );
    return Math.max(0, Math.min(500, Math.floor(lowest / 20) * 20));
  }, [initialProducts]);

  const [category, setCategory] = useState("All");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [style, setStyle] = useState("");
  const [maxPriceGHS, setMaxPriceGHS] = useState<number>(catalogMaxPriceGHS);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [myFitOnly, setMyFitOnly] = useState(false);
  const [sort, setSort] = useState("newest");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const closeMobileFilters = useCallback(() => setMobileFiltersOpen(false), []);
  const mobileDialogRef = useDialogAccessibility<HTMLElement>(
    mobileFiltersOpen,
    closeMobileFilters
  );

  useEffect(() => {
    setMaxPriceGHS((prev) =>
      prev < catalogMaxPriceGHS && prev === 1200
        ? catalogMaxPriceGHS
        : Math.min(prev, catalogMaxPriceGHS)
    );
  }, [catalogMaxPriceGHS]);

  useEffect(() => {
    const qSize = searchParams.get("size");
    if (qSize && ALL_SIZES.includes(qSize)) {
      setSize(qSize);
      setInStockOnly(true);
    }
  }, [searchParams]);

  useEffect(() => {
    setMobileFiltersOpen(false);
  }, [pathname]);

  // Close mobile filter drawer if viewport widens to desktop >= 1024px so body scroll never locks
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(min-width: 1024px)");
    const handleChange = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        setMobileFiltersOpen(false);
      }
    };
    handleChange(mql);
    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileFiltersOpen]);

  const availableColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of initialProducts) {
      for (const v of p.variants) {
        map.set(v.colorName, v.colorHex);
      }
    }
    return Array.from(map.entries());
  }, [initialProducts]);

  const availableStyles = useMemo(() => {
    return Array.from(new Set(initialProducts.map((p) => p.style)));
  }, [initialProducts]);

  const filtered = useMemo(() => {
    let list = initialProducts.filter((p) => {
      if (category !== "All") {
        if (category === "Women" || category === "Men") {
          if (p.category !== category && p.category !== "Unisex") return false;
        } else if (p.category !== category) {
          return false;
        }
      }
      if (style && p.style !== style) return false;
      if (p.priceGHS > maxPriceGHS) return false;
      if (myFitOnly && savedEu) {
        const normalizedSavedEu = savedEu.toLowerCase();
        const normalizedColor = color.trim().toLowerCase();
        const hasSavedFitStock = p.variants.some((v) => {
          if (
            normalizedColor &&
            v.colorName.trim().toLowerCase() !== normalizedColor
          ) {
            return false;
          }
          return v.sizes.some(
            (s) =>
              s.size.trim().toLowerCase() === normalizedSavedEu && s.stock > 0
          );
        });
        if (!hasSavedFitStock) return false;
      }
      if (color || size || inStockOnly) {
        const normalizedColor = color.trim().toLowerCase();
        const normalizedSize = size.trim().toLowerCase();
        const hasMatchingVariant = p.variants.some((v) => {
          if (
            normalizedColor &&
            v.colorName.trim().toLowerCase() !== normalizedColor
          ) {
            return false;
          }
          if (normalizedSize) {
            return v.sizes.some(
              (s) =>
                s.size.trim().toLowerCase() === normalizedSize &&
                (!inStockOnly || s.stock > 0)
            );
          }
          if (inStockOnly) {
            return v.sizes.some((s) => s.stock > 0);
          }
          return true;
        });
        if (!hasMatchingVariant) return false;
      }
      return true;
    });

    if (sort === "price_asc") {
      list = [...list].sort((a, b) => a.priceGHS - b.priceGHS);
    } else if (sort === "price_desc") {
      list = [...list].sort((a, b) => b.priceGHS - a.priceGHS);
    } else if (sort === "best_sellers") {
      list = [...list].sort(
        (a, b) => Number(b.flags.isBestSeller) - Number(a.flags.isBestSeller)
      );
    } else if (sort === "featured") {
      list = [...list].sort(
        (a, b) => Number(b.flags.isFeatured) - Number(a.flags.isFeatured)
      );
    }
    return list;
  }, [initialProducts, category, size, color, style, maxPriceGHS, inStockOnly, myFitOnly, savedEu, sort]);

  function resetFilters() {
    setCategory("All");
    setSize("");
    setColor("");
    setStyle("");
    setMaxPriceGHS(catalogMaxPriceGHS);
    setInStockOnly(false);
    setMyFitOnly(false);
  }

  const activeFilterCount =
    (category !== "All" ? 1 : 0) +
    (size ? 1 : 0) +
    (color ? 1 : 0) +
    (style ? 1 : 0) +
    (maxPriceGHS < catalogMaxPriceGHS ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (myFitOnly && savedEu ? 1 : 0);

  function renderFilterPanel(scope: "desktop" | "mobile") {
    const priceId = `catalog-max-price-${scope}`;
    return (
      <div className="space-y-8 text-sm">
        <div className="flex items-center justify-between border-b border-hairline pb-3">
          <span className="font-medium text-espresso">Filters</span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[44px] lg:min-h-[32px] items-center px-2 -mr-2 text-xs text-coffee hover:underline"
            >
              Clear
            </button>
          )}
        </div>

        {/* Category */}
        <div>
          <p className="text-xs font-medium text-ink-muted mb-2">Category</p>
          <div className="space-y-0.5">
            {["All", "Women", "Men", "Unisex"].map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={category === cat}
                onClick={() => setCategory(cat)}
                className={`flex min-h-[44px] lg:min-h-[36px] w-full items-center text-left text-sm transition-colors duration-150 ${
                  category === cat
                    ? "font-medium text-espresso underline underline-offset-4"
                    : "text-ink-secondary hover:text-espresso"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Style */}
        {availableStyles.length > 0 && (
          <div>
            <p className="text-xs font-medium text-ink-muted mb-2">Style</p>
            <div className="space-y-0.5">
              <button
                type="button"
                aria-pressed={!style}
                onClick={() => setStyle("")}
                className={`flex min-h-[44px] lg:min-h-[36px] w-full items-center text-left text-sm ${
                  !style ? "font-medium text-espresso" : "text-ink-secondary hover:text-espresso"
                }`}
              >
                All
              </button>
              {availableStyles.map((st) => (
                <button
                  key={st}
                  type="button"
                  aria-pressed={style === st}
                  onClick={() => setStyle(st === style ? "" : st)}
                  className={`flex min-h-[44px] lg:min-h-[36px] w-full items-center text-left text-sm ${
                    style === st
                      ? "font-medium text-espresso underline underline-offset-4"
                      : "text-ink-secondary hover:text-espresso"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* EU Size */}
        <div>
          <p className="text-xs font-medium text-ink-muted mb-3">Size (EU)</p>
          <div className="grid grid-cols-3 gap-2">
            {ALL_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                aria-pressed={size === sz}
                onClick={() => setSize(sz === size ? "" : sz)}
                className={`h-11 lg:h-10 border text-xs font-medium tabular-nums transition-colors duration-150 ${
                  size === sz
                    ? "border-espresso bg-espresso text-alabaster"
                    : "border-hairline bg-studio text-espresso hover:border-espresso"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>

        {/* Color */}
        {availableColors.length > 0 && (
          <div>
            <p className="text-xs font-medium text-ink-muted mb-2">Color</p>
            <div className="space-y-1">
              {availableColors.map(([name, hex]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={color === name}
                  onClick={() => setColor(color === name ? "" : name)}
                  className={`flex min-h-[44px] lg:min-h-[36px] w-full items-center gap-2.5 text-left text-sm ${
                    color === name
                      ? "font-medium text-espresso"
                      : "text-ink-secondary hover:text-espresso"
                  }`}
                >
                  <span
                    style={{ backgroundColor: hex }}
                    className="h-3.5 w-3.5 border border-hairline shrink-0"
                  />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Price Range */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label htmlFor={priceId} className="text-xs font-medium text-ink-muted">
              Max price
            </label>
            <span className="text-xs font-medium text-espresso tabular-nums">
              {formatMoney(maxPriceGHS, currency)}
            </span>
          </div>
          <input
            id={priceId}
            type="range"
            min={catalogMinPriceGHS}
            max={catalogMaxPriceGHS}
            step={20}
            value={maxPriceGHS}
            aria-label="Maximum price"
            onChange={(e) => setMaxPriceGHS(Number(e.target.value))}
            className="w-full accent-coffee cursor-pointer"
          />
        </div>

        {/* In Stock Only */}
        <label className="flex min-h-[44px] items-center gap-2.5 cursor-pointer pt-2 border-t border-hairline">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="h-4 w-4 accent-coffee"
          />
          <span className="text-sm text-espresso">In stock only</span>
        </label>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-20 pb-16 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      {/* Header */}
      <div className="border-b border-hairline pb-8">
        <h1 className="font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-secondary">
          {subtitle}
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline py-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            aria-expanded={mobileFiltersOpen}
            className="inline-flex h-11 items-center gap-2 border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:hidden"
          >
            <SlidersHorizontal size={16} strokeWidth={1.5} />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
          <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
            {filtered.length} {filtered.length === 1 ? "slipper" : "slippers"}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="catalog-sort" className="text-xs text-ink-muted hidden min-[400px]:inline">
            Sort
          </label>
          <select
            id="catalog-sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="h-11 lg:h-10 max-w-full border border-hairline bg-studio px-3 text-base sm:text-xs font-medium text-espresso focus:border-espresso"
          >
            <option value="newest">Newest</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
            <option value="best_sellers">Best sellers</option>
          </select>
        </div>
      </div>

      {/* Body Grid */}
      <div className="mt-10 sm:mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain pr-4 pb-4">
          {renderFilterPanel("desktop")}
        </aside>

        <div className="min-w-0 lg:col-span-9">
          {savedEu && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-hairline bg-studio px-4 py-3 text-xs">
              <span className="text-ink-secondary tabular-nums">
                Your saved fit:{" "}
                <strong className="font-medium text-espresso">
                  EU {savedEu}
                </strong>
              </span>
              <button
                type="button"
                aria-pressed={myFitOnly}
                onClick={() => setMyFitOnly((prev) => !prev)}
                className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center border px-3.5 text-xs font-medium tabular-nums transition-colors duration-150 ${
                  myFitOnly
                    ? "border-espresso bg-espresso text-alabaster hover:bg-coffee"
                    : "border-hairline bg-alabaster text-espresso hover:border-espresso"
                }`}
              >
                {myFitOnly ? `Showing EU ${savedEu}` : "Show my fit only"}
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="border border-hairline bg-studio px-6 py-16 sm:px-8 sm:py-20 text-center">
              <p className="font-serif text-2xl font-light text-espresso">
                {initialProducts.length === 0
                  ? "New arrivals coming soon."
                  : "No matching slippers"}
              </p>
              <p className="mt-3 text-sm text-ink-secondary">
                {initialProducts.length === 0
                  ? "Check back shortly for our next drop."
                  : "Clear your filters to see all available slippers."}
              </p>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-6 h-11 bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-14 lg:grid-cols-3">
              {filtered.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              key="filter-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: EASE }}
              onClick={closeMobileFilters}
              aria-hidden="true"
              className="absolute inset-0 bg-espresso/45"
            />
            <motion.aside
              key="filter-panel"
              ref={mobileDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Filter catalog"
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.36, ease: EASE }}
              className="fixed left-0 top-0 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-xs flex-col bg-alabaster border-r border-hairline focus:outline-none"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6">
                <span className="text-sm font-medium text-espresso">Filters</span>
                <button
                  type="button"
                  onClick={closeMobileFilters}
                  aria-label="Close filters"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                {renderFilterPanel("mobile")}
              </div>
              <div className="shrink-0 border-t border-hairline p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={closeMobileFilters}
                  className="h-12 w-full bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 tabular-nums"
                >
                  Show {filtered.length} {filtered.length === 1 ? "slipper" : "slippers"}
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
