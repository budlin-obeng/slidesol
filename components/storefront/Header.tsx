"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Show } from "@clerk/nextjs";
import { Menu, Search, User, Heart, ShoppingBag, ArrowRight } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import {
  ClerkUserControl,
  isClerkConfiguredClient,
} from "@/components/providers/ClerkWrapper";
import { CURRENCY_LIST, CurrencyCode } from "@/lib/currency";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

type PanelKey = "women" | "men" | "collections" | null;

const LEFT_LINKS: { href: string; label: string; panel?: PanelKey }[] = [
  { href: "/", label: "Home" },
  { href: "/collections/new-in", label: "New in" },
  { href: "/collections/women", label: "Women", panel: "women" },
  { href: "/collections/men", label: "Men", panel: "men" },
  { href: "/collections/all", label: "Collections", panel: "collections" },
  { href: "/our-story", label: "Our story" },
];

const PANEL_CONTENT: Record<
  Exclude<PanelKey, null>,
  {
    primaryHeading: string;
    primaryLinks: { label: string; href: string }[];
    secondaryHeading: string;
    secondaryLinks: { label: string; href: string }[];
    feature: {
      code: string;
      title: string;
      subtitle: string;
      href: string;
      image: string;
    };
  }
> = {
  women: {
    primaryHeading: "Women's slippers",
    primaryLinks: [
      { label: "All women's slippers", href: "/collections/women" },
      { label: "New arrivals", href: "/collections/new-in" },
      { label: "Best sellers", href: "/collections/best-sellers" },
      { label: "Unisex archive", href: "/collections/unisex" },
    ],
    secondaryHeading: "Curated edits",
    secondaryLinks: [
      { label: "Coastal Edit", href: "/collections/coastal-edit" },
      { label: "Harmattan Resort", href: "/collections/harmattan-resort" },
      { label: "Foot size scanner", href: "/fit-finder" },
    ],
    feature: {
      code: "Women's edit",
      title: "Women's Slippers",
      subtitle: "Sculpted leather slides, soft padded bridges, and refined warm-climate silhouettes.",
      href: "/collections/women",
      image: "/images/products/sld-004-speaker.jpg",
    },
  },
  men: {
    primaryHeading: "Men's slippers",
    primaryLinks: [
      { label: "All men's slippers", href: "/collections/men" },
      { label: "New arrivals", href: "/collections/new-in" },
      { label: "Best sellers", href: "/collections/best-sellers" },
      { label: "Unisex archive", href: "/collections/unisex" },
    ],
    secondaryHeading: "Curated edits",
    secondaryLinks: [
      { label: "Atelier Core", href: "/collections/atelier-core" },
      { label: "Harmattan Resort", href: "/collections/harmattan-resort" },
      { label: "Foot size scanner", href: "/fit-finder" },
    ],
    feature: {
      code: "Men's edit",
      title: "Men's Slippers",
      subtitle: "Full-grain calfskin, woven espresso uppers, and low stacked leather soles.",
      href: "/collections/men",
      image: "/images/products/sld-003-speaker.jpg",
    },
  },
  collections: {
    primaryHeading: "SLIDESOL collections",
    primaryLinks: [
      { label: "All slippers", href: "/collections/all" },
      { label: "Atelier Core", href: "/collections/atelier-core" },
      { label: "Harmattan Resort", href: "/collections/harmattan-resort" },
      { label: "Coastal Edit", href: "/collections/coastal-edit" },
    ],
    secondaryHeading: "Services & discovery",
    secondaryLinks: [
      { label: "Foot size scanner", href: "/fit-finder" },
      { label: "Ghana delivery guide", href: "/ghana-delivery" },
      { label: "Track your order", href: "/track" },
      { label: "FAQ & client services", href: "/faq" },
    ],
    feature: {
      code: "Seasonal archive",
      title: "New Arrivals",
      subtitle: "Explore the latest Atelier Core, Coastal Edit, and Harmattan Resort releases.",
      href: "/collections/new-in",
      image: "/images/products/sld-001-speaker.jpg",
    },
  },
};

export function Header() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const prefersReducedMotion = useReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [openPanel, setOpenPanel] = useState<PanelKey>(null);
  const { bagCount, wishlist, currency, setCurrency, openDrawer } = useStore();
  const clerkConfigured = isClerkConfiguredClient();

  const navLinkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpenPanel(null);
  }, [pathname]);

  useEffect(() => {
    if (!openPanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const triggerIndex = LEFT_LINKS.findIndex((l) => l.panel === openPanel);
        setOpenPanel(null);
        if (triggerIndex !== -1) {
          navLinkRefs.current[triggerIndex]?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openPanel]);

  function handleOpenDrawer(drawer: "nav" | "search" | "bag") {
    setOpenPanel(null);
    openDrawer(drawer);
  }

  function focusFirstPanelLink() {
    window.requestAnimationFrame(() => {
      const firstLink = panelRef.current?.querySelector<HTMLElement>("a[href]");
      firstLink?.focus();
    });
  }

  function handleNavTriggerKeyDown(
    e: React.KeyboardEvent<HTMLAnchorElement>,
    link: (typeof LEFT_LINKS)[number]
  ) {
    if (!link.panel) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (openPanel !== link.panel) {
        setOpenPanel(link.panel);
      }
      focusFirstPanelLink();
      return;
    }

    if (e.key === "Tab" && !e.shiftKey && openPanel === link.panel) {
      const firstLink = panelRef.current?.querySelector<HTMLElement>("a[href]");
      if (firstLink) {
        e.preventDefault();
        firstLink.focus();
      }
    }
  }

  function handlePanelKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || !openPanel || !panelRef.current) return;
    const links = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>("a[href]")
    );
    if (links.length === 0) return;

    const first = links[0];
    const last = links[links.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const triggerIndex = LEFT_LINKS.findIndex((l) => l.panel === openPanel);

    if (e.shiftKey && active === first && triggerIndex !== -1) {
      e.preventDefault();
      navLinkRefs.current[triggerIndex]?.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      const nextNav = triggerIndex !== -1 ? navLinkRefs.current[triggerIndex + 1] : null;
      setOpenPanel(null);
      nextNav?.focus();
    }
  }

  const isTransparent = isHome && !scrolled && !openPanel;
  const activePanelData = openPanel ? PANEL_CONTENT[openPanel] : null;

  const accountIconLink = (
    <Link
      href="/account"
      aria-label="My SLIDESOL account"
      className="hidden sm:flex h-11 w-10 items-center justify-center transition-opacity duration-150 hover:opacity-70"
    >
      <User size={18} strokeWidth={1.5} />
    </Link>
  );

  return (
    <div
      className="print:hidden"
      onMouseLeave={() => setOpenPanel(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setOpenPanel(null);
        }
      }}
    >
      <header
        className={`fixed inset-x-0 top-0 z-40 h-16 transition-[background-color,border-color,color] duration-300 ease-editorial ${
          isTransparent
            ? "bg-transparent text-alabaster border-b border-transparent"
            : "bg-alabaster/95 backdrop-blur-xs text-espresso border-b border-hairline"
        }`}
      >
        <div className="mx-auto grid h-full max-w-[1440px] grid-cols-[auto_1fr_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-2 px-3 sm:px-6 lg:gap-4 lg:px-8 xl:px-10">
          {/* Left Navigation */}
          <div className="flex min-w-0 items-center justify-self-start">
            <button
              type="button"
              onClick={() => handleOpenDrawer("nav")}
              aria-label="Open menu"
              className="flex h-11 w-11 -ml-2 items-center justify-center lg:hidden transition-opacity duration-150 hover:opacity-70"
            >
              <Menu size={18} strokeWidth={1.5} />
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-3.5 xl:gap-5 2xl:gap-6"
            >
              {LEFT_LINKS.map((link, idx) => {
                const active =
                  link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
                const panelOpen = Boolean(link.panel && openPanel === link.panel);
                return (
                  <Link
                    key={link.href}
                    ref={(el) => {
                      navLinkRefs.current[idx] = el;
                    }}
                    href={link.href}
                    aria-haspopup={link.panel ? "true" : undefined}
                    aria-expanded={link.panel ? panelOpen : undefined}
                    aria-controls={link.panel ? "desktop-nav-panel" : undefined}
                    onMouseEnter={() => setOpenPanel(link.panel || null)}
                    onFocus={() => setOpenPanel(link.panel || null)}
                    onKeyDown={(e) => handleNavTriggerKeyDown(e, link)}
                    className={`whitespace-nowrap py-2 text-[12px] xl:text-[13px] font-medium transition-opacity duration-150 hover:opacity-70 ${
                      active || panelOpen ? "underline underline-offset-8 decoration-[1px]" : ""
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Center Wordmark */}
          <Link
            href="/"
            className="justify-self-center whitespace-nowrap font-serif text-[16px] tracking-[0.14em] sm:text-[22px] sm:tracking-[0.22em] xl:text-[24px] font-normal uppercase transition-opacity duration-150 hover:opacity-80"
          >
            SLIDESOL
          </Link>

          {/* Right Controls */}
          <div className="flex min-w-0 items-center justify-self-end gap-0 sm:gap-2 lg:gap-1.5 xl:gap-3.5 -mr-1.5 sm:mr-0">
            <label className="sr-only" htmlFor="currency-switcher">
              Preview currency
            </label>
            <select
              id="currency-switcher"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={`hidden sm:block h-11 bg-transparent text-[12px] xl:text-[13px] font-medium tabular-nums cursor-pointer pr-1 ${
                isTransparent
                  ? "text-alabaster focus-visible:outline-alabaster"
                  : "text-espresso"
              }`}
            >
              {CURRENCY_LIST.map((code) => (
                <option key={code} value={code} className="bg-alabaster text-espresso">
                  {code}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleOpenDrawer("search")}
              aria-label="Search slippers"
              className="flex h-11 w-11 sm:w-10 items-center justify-center transition-opacity duration-150 hover:opacity-70"
            >
              <Search size={18} strokeWidth={1.5} />
            </button>

            {clerkConfigured ? (
              <>
                <Show when="signed-out">{accountIconLink}</Show>
                <div className="hidden sm:flex items-center">
                  <ClerkUserControl />
                </div>
              </>
            ) : (
              accountIconLink
            )}

            <Link
              href="/account?tab=wishlist"
              aria-label={
                wishlist.length > 0
                  ? `Wishlist (${wishlist.length} saved)`
                  : "Wishlist"
              }
              className="relative flex h-11 w-11 sm:w-10 items-center justify-center transition-opacity duration-150 hover:opacity-70"
            >
              <Heart size={18} strokeWidth={1.5} />
              {wishlist.length > 0 && (
                <span className="absolute right-1 top-1.5 text-[10px] font-medium tabular-nums leading-none">
                  {wishlist.length}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={() => handleOpenDrawer("bag")}
              aria-label={`Shopping bag (${bagCount})`}
              className="relative flex h-11 min-w-[44px] items-center justify-center gap-1 sm:gap-1.5 px-1.5 transition-opacity duration-150 hover:opacity-70"
            >
              <ShoppingBag size={18} strokeWidth={1.5} />
              <span className="text-[12px] font-medium tabular-nums">{bagCount}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Quiet Editorial Desktop Dropdown Panel */}
      <AnimatePresence>
        {activePanelData && (
          <>
            <motion.div
              key="panel-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: EASE }}
              onClick={() => setOpenPanel(null)}
              className="fixed inset-0 top-16 z-[34] hidden bg-espresso/25 lg:block"
            />
            <motion.div
              id="desktop-nav-panel"
              ref={panelRef}
              key={openPanel}
              onKeyDown={handlePanelKeyDown}
              initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: EASE }}
              className="fixed inset-x-0 top-16 z-[35] hidden border-b border-hairline bg-alabaster text-espresso lg:block"
            >
              <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-10 px-10 py-10">
                <div className="col-span-3 space-y-3">
                  <p className="text-xs font-medium text-ink-muted">
                    {activePanelData.primaryHeading}
                  </p>
                  <ul className="space-y-2">
                    {activePanelData.primaryLinks.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpenPanel(null)}
                          className="inline-block py-1 font-serif text-xl text-espresso hover:text-coffee transition-colors duration-150"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="col-span-3 space-y-3 border-l border-hairline pl-8">
                  <p className="text-xs font-medium text-ink-muted">
                    {activePanelData.secondaryHeading}
                  </p>
                  <ul className="space-y-2 text-sm text-ink-secondary">
                    {activePanelData.secondaryLinks.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpenPanel(null)}
                          className="inline-block py-1 hover:text-espresso transition-colors duration-150"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="col-span-6 border-l border-hairline pl-10">
                  <Link
                    href={activePanelData.feature.href}
                    onClick={() => setOpenPanel(null)}
                    className="group grid grid-cols-12 items-center gap-6"
                  >
                    <div className="relative col-span-4 aspect-[3/4] overflow-hidden border border-hairline bg-studio">
                      <Image
                        src={activePanelData.feature.image}
                        alt={activePanelData.feature.title}
                        fill
                        sizes="180px"
                        className="object-cover transition-transform duration-500 ease-editorial group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="col-span-8 space-y-2">
                      <p className="text-[11px] font-medium tracking-[0.1em] text-ink-muted uppercase tabular-nums">
                        {activePanelData.feature.code}
                      </p>
                      <p className="font-serif text-2xl font-normal text-espresso group-hover:text-coffee transition-colors duration-150">
                        {activePanelData.feature.title}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {activePanelData.feature.subtitle}
                      </p>
                      <span className="inline-flex items-center gap-1.5 pt-2 text-xs font-medium text-espresso">
                        <span>Explore collection</span>
                        <ArrowRight size={16} strokeWidth={1.5} />
                      </span>
                    </div>
                  </Link>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
