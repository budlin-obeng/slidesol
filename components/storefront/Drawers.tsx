"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X, Search, Minus, Plus, Trash2, ArrowRight } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { useDialogAccessibility } from "@/components/storefront/useDialogAccessibility";
import { CURRENCY_LIST, CurrencyCode, formatMoney, formatGHS } from "@/lib/currency";
import type { SerializedProduct } from "@/lib/catalog-service";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function StoreDrawers() {
  const {
    activeDrawer,
    closeDrawer,
    bag,
    bagSubtotalGHS,
    updateBagQuantity,
    removeFromBag,
    bagItemKey,
    currency,
    setCurrency,
  } = useStore();

  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SerializedProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasLoadedSearch, setHasLoadedSearch] = useState(false);

  const navDialogRef = useDialogAccessibility<HTMLElement>(activeDrawer === "nav", closeDrawer);
  const searchDialogRef = useDialogAccessibility<HTMLElement>(
    activeDrawer === "search",
    closeDrawer
  );
  const bagDialogRef = useDialogAccessibility<HTMLElement>(activeDrawer === "bag", closeDrawer);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Close open drawers on route change (including browser Back/Forward)
  useEffect(() => {
    closeDrawer();
  }, [pathname, closeDrawer]);

  useEffect(() => {
    if (activeDrawer === "none") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [activeDrawer]);

  // Focus search input after slide-in on fine-pointer desktop only (prevents mobile keyboard jump)
  useEffect(() => {
    if (activeDrawer !== "search") return;
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, prefersReducedMotion ? 20 : 380);
    return () => window.clearTimeout(timer);
  }, [activeDrawer, prefersReducedMotion]);

  useEffect(() => {
    if (activeDrawer !== "search") return;
    let cancelled = false;
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(query.trim())}&limit=6`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Search failed");
        const data = await res.json();
        if (!cancelled) {
          setResults(Array.isArray(data.products) ? data.products : []);
          setHasLoadedSearch(true);
        }
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== "AbortError") {
          setResults([]);
          setHasLoadedSearch(true);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, activeDrawer]);

  const drawerTransition = {
    duration: prefersReducedMotion ? 0 : 0.36,
    ease: EASE,
  };
  const backdropTransition = {
    duration: prefersReducedMotion ? 0 : 0.25,
    ease: EASE,
  };

  const hasOutOfStockItem = bag.some((item) => item.maxStock <= 0);
  const trimmedQuery = query.trim();

  return (
    <AnimatePresence>
      {activeDrawer !== "none" && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={backdropTransition}
            onClick={closeDrawer}
            aria-hidden="true"
            className="fixed inset-0 z-50 bg-espresso/45 print:hidden"
          />

          {/* Navigation Drawer (Left) */}
          {activeDrawer === "nav" && (
            <motion.aside
              key="nav-drawer"
              ref={navDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Store navigation menu"
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              transition={drawerTransition}
              className="fixed left-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-sm flex-col bg-alabaster border-r border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-5 sm:px-6">
                <span className="font-serif text-lg tracking-[0.2em] uppercase">
                  SLIDESOL
                </span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close menu"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6 sm:py-8">
                <div className="space-y-0.5">
                  {[
                    { href: "/", label: "Home" },
                    { href: "/collections/new-in", label: "New in" },
                    { href: "/collections/women", label: "Women" },
                    { href: "/collections/men", label: "Men" },
                    { href: "/collections/all", label: "All collections" },
                    { href: "/collections/atelier-core", label: "Atelier Core" },
                    { href: "/collections/harmattan-resort", label: "Harmattan Resort" },
                    { href: "/collections/coastal-edit", label: "Coastal Edit" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeDrawer}
                      className="flex min-h-[44px] items-center justify-between font-serif text-xl sm:text-2xl text-espresso hover:text-coffee transition-colors duration-150"
                    >
                      <span>{item.label}</span>
                      <ArrowRight size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
                    </Link>
                  ))}
                </div>

                <div className="mt-6 border-t border-hairline pt-5 space-y-0.5 text-sm text-ink-secondary">
                  <Link href="/fit-finder" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Foot size scanner
                  </Link>
                  <Link href="/ghana-delivery" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Ghana delivery
                  </Link>
                  <Link href="/faq" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    FAQ
                  </Link>
                  <Link href="/our-story" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Our story
                  </Link>
                  <Link href="/track" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Track your order
                  </Link>
                  <Link href="/account" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    My SLIDESOL
                  </Link>
                  <Link href="/stores" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Store locator
                  </Link>
                  <Link href="/client-services" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Client services
                  </Link>
                </div>

                <div className="mt-6 border-t border-hairline pt-6 pb-[env(safe-area-inset-bottom)]">
                  <p className="text-xs text-ink-muted mb-3">Preview currency</p>
                  <div className="grid grid-cols-4 gap-2">
                    {CURRENCY_LIST.map((code) => (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={currency === code}
                        onClick={() => setCurrency(code as CurrencyCode)}
                        className={`min-h-[44px] px-3 text-xs font-medium tabular-nums border transition-colors duration-150 ${
                          currency === code
                            ? "border-espresso bg-espresso text-alabaster"
                            : "border-hairline text-espresso hover:border-espresso"
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.aside>
          )}

          {/* Instant Search Drawer (Right) */}
          {activeDrawer === "search" && (
            <motion.aside
              key="search-drawer"
              ref={searchDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Search catalog"
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={drawerTransition}
              className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-md flex-col bg-alabaster border-l border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-5 sm:px-6">
                <span className="text-sm font-medium text-espresso">Search catalog</span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close search"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <div className="shrink-0 border-b border-hairline px-5 py-4 sm:px-6">
                <label htmlFor="drawer-search-input" className="sr-only">
                  Search slippers by name or catalog code
                </label>
                <div className="flex items-center gap-2 border border-hairline bg-studio pl-3 pr-1 h-11 focus-within:border-espresso transition-colors duration-150">
                  <Search size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
                  <input
                    id="drawer-search-input"
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name or code (e.g. SLD-001)"
                    className="h-full w-full min-w-0 bg-transparent text-sm text-espresso placeholder:text-ink-muted focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="flex h-11 min-w-[44px] shrink-0 items-center justify-center px-2 text-xs text-ink-muted hover:text-espresso"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6 pb-[env(safe-area-inset-bottom)]">
                <div className="flex items-center justify-between mb-4" aria-live="polite">
                  <span className="text-xs text-ink-muted">
                    {trimmedQuery ? "Matching slippers" : "Featured catalog"}
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    {searching || !hasLoadedSearch ? "Searching" : `${results.length} results`}
                  </span>
                </div>

                {(searching && results.length === 0) || !hasLoadedSearch ? (
                  <div className="divide-y divide-hairline" aria-label="Loading search results">
                    {[0, 1, 2].map((idx) => (
                      <div key={idx} className="flex items-center gap-4 py-4">
                        <div className="h-20 w-16 shrink-0 border border-hairline bg-beige/50" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-16 bg-beige/70" />
                          <div className="h-4 w-40 bg-beige/60" />
                          <div className="h-3 w-20 bg-beige/50" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : results.length === 0 ? (
                  <p className="text-sm text-ink-secondary py-8" role="status">
                    {trimmedQuery
                      ? `No slippers matched "${trimmedQuery}". Try searching by model name or catalog code such as SLD-001.`
                      : "No featured slippers are currently available."}
                  </p>
                ) : (
                  <div className="divide-y divide-hairline">
                    {results.map((item) => (
                      <Link
                        key={item.productCode}
                        href={`/product/${item.slug}`}
                        onClick={closeDrawer}
                        className="flex items-center gap-4 py-4 group"
                      >
                        <div className="relative h-20 w-16 shrink-0 bg-studio border border-hairline overflow-hidden">
                          <Image
                            src={item.images.speaker}
                            alt={item.name}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase tabular-nums">
                            {item.productCode}
                          </p>
                          <p className="mt-0.5 text-sm font-medium text-espresso group-hover:text-coffee transition-colors duration-150 truncate">
                            {item.name}
                          </p>
                          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                            {formatMoney(item.priceGHS, currency)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </motion.aside>
          )}

          {/* Shopping Bag Drawer (Right) */}
          {activeDrawer === "bag" && (
            <motion.aside
              key="bag-drawer"
              ref={bagDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Shopping bag"
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={drawerTransition}
              className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-md flex-col bg-alabaster border-l border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-5 sm:px-6">
                <span className="text-sm font-medium text-espresso tabular-nums">
                  Shopping bag ({bag.reduce((s, i) => s + i.quantity, 0)})
                </span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close shopping bag"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              {bag.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 sm:px-8 text-center">
                  <p className="font-serif text-2xl text-espresso">Your bag is empty</p>
                  <p className="mt-2 text-sm text-ink-secondary">
                    Explore curated imported leather, suede, and sculpted luxury slippers.
                  </p>
                  <Link
                    href="/collections/all"
                    onClick={closeDrawer}
                    className="mt-6 inline-flex min-h-[44px] items-center justify-center bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                  >
                    Explore slippers
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto px-5 sm:px-6 divide-y divide-hairline">
                    {bag.map((item) => {
                      const key = bagItemKey(item);
                      const isSoldOut = item.maxStock <= 0;
                      const atMin = item.quantity <= 1 || isSoldOut;
                      const atMax = isSoldOut || item.quantity >= item.maxStock;
                      return (
                        <div key={key} className="flex gap-3.5 sm:gap-4 py-4 sm:py-5">
                          <Link
                            href={`/product/${item.slug}`}
                            onClick={closeDrawer}
                            className="relative h-24 w-20 shrink-0 bg-studio border border-hairline overflow-hidden"
                          >
                            <Image
                              src={item.image}
                              alt={item.name}
                              fill
                              sizes="80px"
                              className="object-cover"
                            />
                          </Link>

                          <div className="flex flex-1 flex-col justify-between min-w-0">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium tracking-wider text-ink-muted uppercase tabular-nums">
                                  {item.productCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeFromBag(key)}
                                  aria-label={`Remove ${item.name}`}
                                  className="flex h-11 w-11 -mr-2.5 -my-2 items-center justify-center text-ink-muted hover:text-espresso transition-colors duration-150"
                                >
                                  <Trash2 size={16} strokeWidth={1.5} />
                                </button>
                              </div>
                              <Link
                                href={`/product/${item.slug}`}
                                onClick={closeDrawer}
                                className="text-sm font-medium text-espresso hover:text-coffee block truncate"
                              >
                                {item.name}
                              </Link>
                              <p className="mt-1 text-xs text-ink-secondary truncate tabular-nums">
                                {item.color} · EU {item.size}
                              </p>
                              {isSoldOut && (
                                <p role="alert" className="mt-1 text-xs font-medium text-red-700">
                                  Sold out — remove this pair to continue
                                </p>
                              )}
                            </div>

                            <div className="mt-3 flex items-center justify-between gap-2">
                              <div className="flex items-center border border-hairline bg-studio">
                                <button
                                  type="button"
                                  disabled={atMin}
                                  onClick={() => updateBagQuantity(key, item.quantity - 1)}
                                  aria-label={`Decrease quantity for ${item.name}`}
                                  className="flex h-11 w-11 items-center justify-center text-espresso hover:bg-beige transition-colors duration-150 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                  <Minus size={16} strokeWidth={1.5} />
                                </button>
                                <span className="w-8 text-center text-xs font-medium tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={atMax}
                                  onClick={() => updateBagQuantity(key, item.quantity + 1)}
                                  aria-label={`Increase quantity for ${item.name}`}
                                  className="flex h-11 w-11 items-center justify-center text-espresso hover:bg-beige transition-colors duration-150 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                >
                                  <Plus size={16} strokeWidth={1.5} />
                                </button>
                              </div>

                              <span className="shrink-0 text-sm font-medium text-espresso tabular-nums">
                                {formatMoney(item.unitPriceGHS * item.quantity, currency)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="shrink-0 border-t border-hairline bg-alabaster px-5 py-5 sm:px-6 sm:py-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-ink-secondary tabular-nums">
                      <span>Subtotal</span>
                      <span>{formatMoney(bagSubtotalGHS, currency)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-secondary tabular-nums">
                      <span>Delivery (Accra Speedaf min.)</span>
                      <span>From {formatMoney(40, currency)}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-hairline pt-2.5 text-sm font-medium text-espresso tabular-nums">
                      <span>Estimated total (Accra min.)</span>
                      <span>{formatMoney(bagSubtotalGHS + 40, currency)}</span>
                    </div>
                    {currency !== "GHS" && (
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        Paystack checkout settles in GHS: {formatGHS(bagSubtotalGHS)} + delivery
                      </p>
                    )}
                    <p className="text-[11px] text-ink-muted">
                      Discount codes and exact Speedaf Ghana, in-store pickup, or DHL International rates apply at checkout.
                    </p>
                    {hasOutOfStockItem ? (
                      <div className="space-y-2 pt-1">
                        <p role="alert" className="text-xs font-medium text-red-700">
                          One or more pairs in your bag sold out. Remove unavailable items before checkout.
                        </p>
                        <button
                          type="button"
                          disabled
                          className="flex min-h-[48px] w-full items-center justify-center bg-espresso/45 text-sm font-medium text-alabaster cursor-not-allowed"
                        >
                          Remove sold-out items to checkout
                        </button>
                      </div>
                    ) : (
                      <Link
                        href="/checkout"
                        onClick={closeDrawer}
                        className="mt-1 flex min-h-[48px] w-full items-center justify-center bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                      >
                        Proceed to checkout
                      </Link>
                    )}
                  </div>
                </>
              )}
            </motion.aside>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
