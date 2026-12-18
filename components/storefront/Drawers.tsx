"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  X,
  Search,
  Minus,
  Plus,
  Trash2,
  ArrowRight,
  Heart,
  MessageCircle,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";
import { useDialogAccessibility } from "@/components/storefront/useDialogAccessibility";
import { CURRENCY_LIST, CurrencyCode, formatMoney, formatGHS } from "@/lib/currency";
import { SITE_CONFIG } from "@/lib/site-config";
import type { SerializedProduct } from "@/lib/catalog-service";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const FALLBACK_PRODUCT_IMAGE = "/images/products/sld-001-speaker.jpg";

export function StoreDrawers() {
  const {
    activeDrawer,
    openDrawer,
    closeDrawer,
    quickAddProduct,
    closeQuickAdd,
    bag,
    bagSubtotalGHS,
    addToBag,
    updateBagQuantity,
    removeFromBag,
    bagItemKey,
    currency,
    setCurrency,
    isSignedIn,
    wishlist,
  } = useStore();
  const clerkConfigured = isClerkConfiguredClient();

  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SerializedProduct[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasLoadedSearch, setHasLoadedSearch] = useState(false);
  const [quickAddVariantIndex, setQuickAddVariantIndex] = useState(0);
  const [quickAddSize, setQuickAddSize] = useState<string | null>(null);
  const [quickAddHint, setQuickAddHint] = useState(false);

  const navDialogRef = useDialogAccessibility<HTMLElement>(activeDrawer === "nav", closeDrawer);
  const searchDialogRef = useDialogAccessibility<HTMLElement>(
    activeDrawer === "search",
    closeDrawer
  );
  const bagDialogRef = useDialogAccessibility<HTMLElement>(activeDrawer === "bag", closeDrawer);
  const quickAddDialogRef = useDialogAccessibility<HTMLElement>(
    quickAddProduct !== null,
    closeQuickAdd
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Reset Quick-Add selection whenever a different product is opened
  useEffect(() => {
    if (!quickAddProduct) {
      setQuickAddSize(null);
      setQuickAddHint(false);
      return;
    }
    const firstInStockIdx = quickAddProduct.variants.findIndex((v) =>
      v.sizes.some((s) => s.stock > 0)
    );
    const resolvedIdx = firstInStockIdx >= 0 ? firstInStockIdx : 0;
    setQuickAddVariantIndex(resolvedIdx);
    const inStockSizes =
      quickAddProduct.variants[resolvedIdx]?.sizes.filter((s) => s.stock > 0) || [];
    setQuickAddSize(inStockSizes.length === 1 ? inStockSizes[0].size : null);
    setQuickAddHint(false);
  }, [quickAddProduct]);

  // Close open drawers and quick-add sheet on route change (including browser Back/Forward)
  useEffect(() => {
    closeDrawer();
    closeQuickAdd();
  }, [pathname, closeDrawer, closeQuickAdd]);

  const isAnyOverlayOpen = activeDrawer !== "none" || quickAddProduct !== null;

  useEffect(() => {
    if (!isAnyOverlayOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isAnyOverlayOpen]);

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

  const bagWhatsAppUrl = (() => {
    const lines = bag.map(
      (item) =>
        `${item.quantity}x ${item.name} (${item.productCode}, ${item.color}, EU ${item.size})`
    );
    const message =
      lines.length > 0
        ? `Hello SLIDESOL, I have a question about my bag: ${lines.join("; ")}.`
        : "Hello SLIDESOL, I have a question about an order.";
    return `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
      message
    )}`;
  })();

  const selectedQuickAddVariant =
    quickAddProduct?.variants[quickAddVariantIndex] || quickAddProduct?.variants[0] || null;
  const selectedQuickAddSizeObj =
    selectedQuickAddVariant?.sizes.find((s) => s.size === quickAddSize) || null;

  function handleQuickAddSubmit() {
    if (!quickAddProduct || !selectedQuickAddVariant) return;
    if (!selectedQuickAddSizeObj || selectedQuickAddSizeObj.stock <= 0) {
      setQuickAddHint(true);
      return;
    }

    addToBag({
      productId: quickAddProduct._id,
      productCode: quickAddProduct.productCode,
      name: quickAddProduct.name,
      slug: quickAddProduct.slug,
      image: quickAddProduct.images.speaker || FALLBACK_PRODUCT_IMAGE,
      color: selectedQuickAddVariant.colorName,
      colorHex: selectedQuickAddVariant.colorHex,
      size: selectedQuickAddSizeObj.size,
      quantity: 1,
      unitPriceGHS: quickAddProduct.priceGHS,
      maxStock: selectedQuickAddSizeObj.stock,
    });
    closeQuickAdd();
    openDrawer("bag");
  }

  return (
    <AnimatePresence>
      {isAnyOverlayOpen && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={backdropTransition}
            onClick={() => {
              closeDrawer();
              closeQuickAdd();
            }}
            aria-hidden="true"
            style={{ backgroundColor: "rgba(31, 24, 20, 0.48)" }}
            className="fixed inset-0 z-50 print:hidden"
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
              className="fixed left-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-sm flex-col bg-alabaster text-espresso border-r border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6">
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

              {/* Top Utility Band: Currency Selector for Easy Diaspora Access */}
              <div className="shrink-0 border-b border-hairline bg-beige/40 px-4 sm:px-6 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                  <span className="text-xs text-ink-muted">Currency</span>
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Currency">
                    {CURRENCY_LIST.map((code) => (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={currency === code}
                        onClick={() => setCurrency(code as CurrencyCode)}
                        className={`min-h-[44px] min-w-[44px] px-2 text-xs font-medium tabular-nums border transition-colors duration-150 ${
                          currency === code
                            ? "border-espresso bg-espresso text-alabaster"
                            : "border-hairline bg-alabaster text-espresso hover:border-espresso"
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-7 sm:py-8 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">
                <div className="space-y-1">
                  {[
                    { href: "/", label: "Home" },
                    { href: "/collections/new-in", label: "New in" },
                    { href: "/collections/women", label: "Women" },
                    { href: "/collections/men", label: "Men" },
                    { href: "/collections/all", label: "All slippers" },
                  ].map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeDrawer}
                      className="flex min-h-[48px] items-center justify-between font-serif text-2xl text-espresso hover:text-coffee transition-colors duration-150"
                    >
                      <span>{item.label}</span>
                      <ArrowRight size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
                    </Link>
                  ))}
                </div>

                <div className="mt-7 border-t border-hairline pt-6 space-y-1 text-sm text-ink-secondary">
                  <Link
                    href={isSignedIn ? "/account" : clerkConfigured ? "/sign-in" : "/account"}
                    onClick={closeDrawer}
                    className="flex min-h-[44px] items-center font-medium text-espresso hover:text-coffee transition-colors duration-150"
                  >
                    {isSignedIn ? "My account" : "Sign in"}
                  </Link>
                  <Link href="/fit-finder" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Size &amp; fit finder
                  </Link>
                  <Link href="/ghana-delivery" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Ghana delivery
                  </Link>
                  <Link href="/track" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Track order
                  </Link>
                  <Link href="/faq" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    FAQ
                  </Link>
                  <Link href="/account?tab=wishlist" onClick={closeDrawer} className="flex min-h-[44px] items-center justify-between hover:text-espresso">
                    <span className="inline-flex items-center gap-2">
                      <Heart size={16} strokeWidth={1.5} />
                      <span>Wishlist</span>
                    </span>
                    {wishlist.length > 0 && (
                      <span className="text-xs tabular-nums text-ink-muted">{wishlist.length}</span>
                    )}
                  </Link>
                  <Link href="/stores" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Store locator
                  </Link>
                  <Link href="/our-story" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Our story
                  </Link>
                  <Link href="/client-services" onClick={closeDrawer} className="flex min-h-[44px] items-center hover:text-espresso">
                    Contact us
                  </Link>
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
              className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-md flex-col bg-alabaster text-espresso border-l border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6">
                <span className="text-sm font-medium text-espresso">Search</span>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close search"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <div className="shrink-0 border-b border-hairline px-6 py-4">
                <label htmlFor="drawer-search-input" className="sr-only">
                  Search slippers by name or code
                </label>
                <div className="flex items-center gap-2 border border-hairline bg-studio pl-3 pr-1 h-12 focus-within:border-espresso transition-colors duration-150">
                  <Search size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
                  <input
                    id="drawer-search-input"
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search slippers or code"
                    className="h-full w-full min-w-0 bg-transparent text-base sm:text-sm text-espresso placeholder:text-ink-muted focus:outline-none"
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

              <div className="flex-1 overflow-y-auto px-6 py-6 pb-[env(safe-area-inset-bottom)]">
                <div className="flex items-center justify-between mb-4" aria-live="polite">
                  <span className="text-xs text-ink-muted">
                    {trimmedQuery ? "Results" : "Available"}
                  </span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    {searching || !hasLoadedSearch ? "Searching" : `${results.length} found`}
                  </span>
                </div>

                {(searching && results.length === 0) || !hasLoadedSearch ? (
                  <div className="divide-y divide-hairline" aria-label="Loading search results">
                    {[0, 1, 2].map((idx) => (
                      <div key={idx} className="flex items-center gap-4 py-4">
                        <div className="h-20 w-16 shrink-0 border border-hairline bg-beige" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-16 bg-beige" />
                          <div className="h-4 w-40 bg-beige" />
                          <div className="h-3 w-20 bg-beige" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : results.length === 0 ? (
                  <p className="text-sm text-ink-secondary py-8" role="status">
                    {trimmedQuery
                      ? `No slippers found for "${trimmedQuery}".`
                      : "No slippers available right now."}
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
              className="fixed right-0 top-0 z-50 flex h-[100dvh] w-full max-w-[92vw] sm:max-w-md flex-col bg-alabaster text-espresso border-l border-hairline focus:outline-none print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6">
                <span className="text-sm font-medium text-espresso tabular-nums">
                  Bag ({bag.reduce((s, i) => s + i.quantity, 0)})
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
                    Add a pair to get started.
                  </p>
                  <Link
                    href="/collections/all"
                    onClick={closeDrawer}
                    className="mt-6 inline-flex min-h-[48px] items-center justify-center bg-espresso px-7 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                  >
                    Shop slippers
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto px-6 divide-y divide-hairline">
                    {bag.map((item) => {
                      const key = bagItemKey(item);
                      const isSoldOut = item.maxStock <= 0;
                      const atMin = item.quantity <= 1 || isSoldOut;
                      const atMax = isSoldOut || item.quantity >= item.maxStock;
                      return (
                        <div key={key} className="flex gap-4 py-5">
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
                                <p role="alert" className="mt-1 text-xs font-medium text-[#9B2C2C]">
                                  Sold out — remove to continue.
                                </p>
                              )}
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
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

                  <div className="shrink-0 border-t border-hairline bg-alabaster px-6 py-5 sm:py-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3">
                    <div className="flex items-center justify-between text-sm font-medium text-espresso tabular-nums">
                      <span>Subtotal</span>
                      <span>{formatMoney(bagSubtotalGHS, currency)}</span>
                    </div>
                    {currency !== "GHS" && (
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        Paid in GHS at checkout: {formatGHS(bagSubtotalGHS)}.
                      </p>
                    )}
                    <p className="text-xs text-ink-muted">
                      Free store pickup · Delivery from GHS 40 at checkout.
                    </p>
                    {hasOutOfStockItem ? (
                      <div className="space-y-2 pt-1">
                        <p role="alert" className="text-xs font-medium text-[#9B2C2C]">
                          Remove sold-out items to continue.
                        </p>
                        <button
                          type="button"
                          disabled
                          className="flex min-h-[48px] w-full items-center justify-center bg-espresso opacity-50 text-sm font-medium text-alabaster cursor-not-allowed"
                        >
                          Remove sold-out items
                        </button>
                      </div>
                    ) : (
                      <Link
                        href="/checkout"
                        onClick={closeDrawer}
                        className="mt-1 flex min-h-[48px] w-full items-center justify-center bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                      >
                        Checkout
                      </Link>
                    )}
                    <a
                      href={bagWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 border border-hairline bg-alabaster px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150"
                    >
                      <MessageCircle size={16} strokeWidth={1.5} />
                      <span>Questions? Message us on WhatsApp</span>
                    </a>
                  </div>
                </>
              )}
            </motion.aside>
          )}

          {/* Quick-Add Size Sheet (Bottom sheet on mobile < 640px, Right slide-over on desktop) */}
          {quickAddProduct && selectedQuickAddVariant && (
            <motion.aside
              key="quick-add-sheet"
              ref={quickAddDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={`Quick add ${quickAddProduct.name}`}
              tabIndex={-1}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              transition={drawerTransition}
              className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] w-full flex-col border-t border-hairline bg-alabaster text-espresso focus:outline-none sm:inset-y-0 sm:left-auto sm:right-0 sm:h-[100dvh] sm:max-h-none sm:max-w-md sm:border-t-0 sm:border-l print:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-6">
                <span className="text-sm font-medium text-espresso">Quick add</span>
                <button
                  type="button"
                  onClick={closeQuickAdd}
                  aria-label="Close quick add"
                  className="flex h-11 w-11 -mr-2 items-center justify-center text-espresso hover:opacity-70"
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
                {/* Product Summary */}
                <div className="flex items-start gap-4 border-b border-hairline pb-5">
                  <div className="relative h-24 w-20 shrink-0 overflow-hidden border border-hairline bg-studio">
                    <Image
                      src={quickAddProduct.images.speaker || FALLBACK_PRODUCT_IMAGE}
                      alt={quickAddProduct.name}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted tabular-nums">
                      {quickAddProduct.productCode}
                    </p>
                    <p className="text-base font-medium leading-snug text-espresso">
                      {quickAddProduct.name}
                    </p>
                    <p className="text-sm text-ink-secondary tabular-nums">
                      {formatMoney(quickAddProduct.priceGHS, currency)}
                    </p>
                  </div>
                </div>

                {/* Color Selector (if multiple variants) */}
                {quickAddProduct.variants.length > 1 && (
                  <div className="space-y-2.5">
                    <p className="text-xs text-ink-muted">
                      Color:{" "}
                      <span className="font-medium text-espresso">
                        {selectedQuickAddVariant.colorName}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {quickAddProduct.variants.map((variant, idx) => {
                        const active = idx === quickAddVariantIndex;
                        return (
                          <button
                            key={variant.colorName}
                            type="button"
                            onClick={() => {
                              setQuickAddVariantIndex(idx);
                              const nextInStock = variant.sizes.filter((s) => s.stock > 0);
                              setQuickAddSize(
                                nextInStock.length === 1 ? nextInStock[0].size : null
                              );
                              setQuickAddHint(false);
                            }}
                            aria-pressed={active}
                            className={`inline-flex min-h-[44px] items-center gap-2 border px-3 text-xs font-medium transition-colors duration-150 ${
                              active
                                ? "border-espresso bg-studio text-espresso"
                                : "border-hairline bg-alabaster text-ink-secondary hover:border-espresso"
                            }`}
                          >
                            <span
                              style={{ backgroundColor: variant.colorHex }}
                              className="h-3 w-3 border border-hairline"
                            />
                            <span>{variant.colorName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* EU Size Grid */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-espresso">Select EU size</p>
                    <Link
                      href="/fit-finder"
                      onClick={closeQuickAdd}
                      className="inline-flex min-h-[44px] items-center -my-2 text-xs text-ink-muted underline underline-offset-4 hover:text-espresso"
                    >
                      Size &amp; fit finder
                    </Link>
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                    {selectedQuickAddVariant.sizes.map((sz) => {
                      const outOfStock = sz.stock <= 0;
                      const selected = quickAddSize === sz.size;
                      return (
                        <button
                          key={sz.size}
                          type="button"
                          disabled={outOfStock}
                          aria-pressed={selected}
                          onClick={() => {
                            setQuickAddSize(sz.size);
                            setQuickAddHint(false);
                          }}
                          className={`flex min-h-[44px] items-center justify-center border text-xs font-medium tabular-nums transition-colors duration-150 ${
                            outOfStock
                              ? "border-hairline bg-beige/40 text-ink-muted line-through opacity-50 cursor-not-allowed"
                              : selected
                                ? "border-espresso bg-espresso text-alabaster"
                                : "border-hairline bg-studio text-espresso hover:border-espresso"
                          }`}
                        >
                          {sz.size}
                        </button>
                      );
                    })}
                  </div>
                  {quickAddHint && (
                    <p role="alert" className="text-xs font-medium text-[#9B2C2C]">
                      Select an available EU size to continue.
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 border-t border-hairline bg-alabaster px-6 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2.5">
                <button
                  type="button"
                  onClick={handleQuickAddSubmit}
                  className="flex min-h-[48px] w-full items-center justify-center bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                >
                  Add to bag
                </button>
                <Link
                  href={`/product/${quickAddProduct.slug}`}
                  onClick={closeQuickAdd}
                  className="flex min-h-[44px] w-full items-center justify-center text-xs font-medium text-ink-secondary hover:text-espresso transition-colors duration-150"
                >
                  View full details
                </Link>
              </div>
            </motion.aside>
          )}
        </>
      )}
    </AnimatePresence>
  );
}
