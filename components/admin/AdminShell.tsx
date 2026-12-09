"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Package,
  Truck,
  Layers,
  Tag,
  RotateCcw,
  ExternalLink,
  LogOut,
  Database,
  Menu,
  X,
} from "lucide-react";
import { isClerkConfiguredClient } from "@/components/providers/ClerkWrapper";

const NAV_ITEMS = [
  { href: "/admin", label: "Sales & overview", icon: BarChart3 },
  { href: "/admin/products", label: "Products", icon: Package },
  { href: "/admin/orders", label: "Orders & tracking", icon: Truck },
  { href: "/admin/inventory", label: "Inventory monitor", icon: Layers },
  { href: "/admin/discounts", label: "Discounts", icon: Tag },
  { href: "/admin/returns", label: "Returns & exchanges", icon: RotateCcw },
];

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;
const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

interface SignOutButtonProps {
  onBeforeSignOut?: () => void;
  onError: (message: string) => void;
}

function LocalSignOutButton({ onBeforeSignOut, onError }: SignOutButtonProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    onError("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onError(data.error || "Unable to sign out.");
        return;
      }
      onBeforeSignOut?.();
      router.push("/admin/login");
      router.refresh();
    } catch {
      onError("Network error while signing out.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={handleLogout}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-[4px] px-2.5 text-xs text-ink-secondary hover:bg-alabaster hover:text-espresso transition-colors duration-150 disabled:opacity-60 lg:h-9 lg:min-h-0 ${FOCUS_RING}`}
    >
      <LogOut size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
      <span className="truncate">{signingOut ? "Signing out..." : "Sign out"}</span>
    </button>
  );
}

function ClerkAwareSignOutButton({
  onBeforeSignOut,
  onError,
}: SignOutButtonProps) {
  const router = useRouter();
  const clerk = useClerk();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    onError("");
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        onError(data.error || "Unable to clear admin session.");
        return;
      }

      if (!clerk.loaded || !clerk.session) {
        onBeforeSignOut?.();
        router.push("/admin/login");
        router.refresh();
        return;
      }

      try {
        await clerk.signOut({ redirectUrl: "/admin/login" });
        onBeforeSignOut?.();
      } catch {
        onError(
          "Unable to complete Clerk sign-out. Please try again or refresh the page."
        );
      }
    } catch {
      onError("Network error while signing out.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <button
      type="button"
      disabled={signingOut}
      onClick={handleLogout}
      className={`flex min-h-11 w-full items-center gap-2.5 rounded-[4px] px-2.5 text-xs text-ink-secondary hover:bg-alabaster hover:text-espresso transition-colors duration-150 disabled:opacity-60 lg:h-9 lg:min-h-0 ${FOCUS_RING}`}
    >
      <LogOut size={16} strokeWidth={1.5} className="shrink-0 text-ink-muted" />
      <span className="truncate">{signingOut ? "Signing out..." : "Sign out"}</span>
    </button>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isProduction = process.env.NODE_ENV === "production";
  const clerkConfigured = isClerkConfiguredClient();

  const [seeding, setSeeding] = useState(false);
  const [confirmingSeed, setConfirmingSeed] = useState(false);
  const [seedMessage, setSeedMessage] = useState("");
  const [seedError, setSeedError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const wasDrawerOpenRef = useRef(false);

  // Close mobile/tablet drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  // Force drawer closed if viewport widens to desktop (>= 1024px)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setDrawerOpen(false);
      }
    };
    if (mq.matches) {
      setDrawerOpen(false);
    }
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  // Lock body scroll, trap focus, and handle Escape while drawer is open
  useEffect(() => {
    if (!drawerOpen) {
      if (wasDrawerOpenRef.current) {
        wasDrawerOpenRef.current = false;
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
          menuButtonRef.current?.focus();
        }
      }
      return;
    }

    wasDrawerOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDrawerOpen(false);
        return;
      }

      if (e.key === "Tab" && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (
            document.activeElement === first ||
            !drawerRef.current.contains(document.activeElement)
          ) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !drawerRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  const activeNavItem =
    NAV_ITEMS.find((item) =>
      item.href === "/admin"
        ? pathname === "/admin"
        : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];

  async function handleSeedConfirm() {
    if (isProduction || seeding) return;
    setSeeding(true);
    setConfirmingSeed(false);
    setSeedMessage("");
    setSeedError("");
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSeedError(data.error || "Seed failed.");
        return;
      }
      setSeedMessage(
        `Seeded ${data.productsCount ?? 0} slipper models. Reloading...`
      );
      window.setTimeout(() => {
        window.location.reload();
      }, 450);
    } catch {
      setSeedError("Could not connect to MongoDB.");
    } finally {
      setSeeding(false);
    }
  }

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <nav
        aria-label="Store operations"
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-5 space-y-1"
      >
        <p className="px-2.5 pb-2 text-[11px] font-medium text-ink-muted">
          Store operations
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] transition-colors duration-150 lg:h-9 lg:min-h-0 ${FOCUS_RING} ${
                active
                  ? "border border-hairline bg-beige/70 font-medium text-espresso"
                  : "border border-transparent text-ink-secondary hover:bg-alabaster hover:text-espresso"
              }`}
            >
              <Icon
                size={16}
                strokeWidth={1.5}
                className={`shrink-0 ${
                  active ? "text-coffee" : "text-ink-muted"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderUtilityActions(onNavigate?: () => void) {
    return (
      <div className="shrink-0 space-y-2 border-t border-hairline p-4">
        {!isProduction && (
          <div className="space-y-2">
            {confirmingSeed ? (
              <div className="space-y-2 rounded-[4px] border border-hairline bg-alabaster p-2.5">
                <p className="text-[11px] leading-snug text-espresso">
                  Seed sample catalog and orders into MongoDB?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedConfirm}
                    className={`min-h-11 flex-1 rounded-[4px] bg-espresso px-2.5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 lg:h-8 lg:min-h-0 lg:text-[11px] ${FOCUS_RING}`}
                  >
                    {seeding ? "Seeding..." : "Confirm seed"}
                  </button>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => setConfirmingSeed(false)}
                    className={`min-h-11 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 lg:h-8 lg:min-h-0 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={seeding}
                onClick={() => {
                  setSeedError("");
                  setSeedMessage("");
                  setConfirmingSeed(true);
                }}
                className={`flex min-h-11 w-full items-center gap-2.5 rounded-[4px] border border-hairline bg-alabaster px-2.5 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 disabled:opacity-60 lg:h-9 lg:min-h-0 ${FOCUS_RING}`}
              >
                <Database
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-ink-muted"
                />
                <span className="truncate">
                  {seeding ? "Seeding..." : "Run sample seeder"}
                </span>
              </button>
            )}
            {seedMessage && (
              <p
                role="status"
                className="px-1 text-[11px] leading-snug text-coffee tabular-nums"
              >
                {seedMessage}
              </p>
            )}
            {seedError && (
              <p
                role="alert"
                className="rounded-[4px] border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] leading-snug text-red-800"
              >
                {seedError}
              </p>
            )}
          </div>
        )}

        <Link
          href="/"
          onClick={onNavigate}
          className={`flex min-h-11 w-full items-center gap-2.5 rounded-[4px] px-2.5 text-xs text-ink-secondary hover:bg-alabaster hover:text-espresso transition-colors duration-150 lg:h-9 lg:min-h-0 ${FOCUS_RING}`}
        >
          <ExternalLink
            size={16}
            strokeWidth={1.5}
            className="shrink-0 text-ink-muted"
          />
          <span className="truncate">View storefront</span>
        </Link>

        {clerkConfigured ? (
          <ClerkAwareSignOutButton
            onBeforeSignOut={() => setDrawerOpen(false)}
            onError={setLogoutError}
          />
        ) : (
          <LocalSignOutButton
            onBeforeSignOut={() => setDrawerOpen(false)}
            onError={setLogoutError}
          />
        )}

        {logoutError && (
          <p
            role="alert"
            className="rounded-[4px] border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] leading-snug text-red-800"
          >
            {logoutError}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-alabaster text-espresso">
      {/* Desktop Pinned 256px Admin Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-hairline bg-studio lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:h-[100dvh]">
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-5">
          <div>
            <Link
              href="/admin"
              className={`rounded-[2px] font-serif text-lg tracking-[0.2em] uppercase text-espresso ${FOCUS_RING}`}
            >
              SLIDESOL
            </Link>
            <p className="text-[11px] text-ink-muted">Operations portal</p>
          </div>
        </div>

        {renderNavLinks()}
        {renderUtilityActions()}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-espresso/35"
            />

            <motion.aside
              ref={drawerRef}
              id="admin-mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Admin navigation"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.26, ease: EASE_OUT_EXPO }}
              className="relative z-10 flex h-[100dvh] w-[288px] max-w-[86vw] flex-col border-r border-hairline bg-studio"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-hairline px-4">
                <div className="min-w-0">
                  <Link
                    href="/admin"
                    onClick={() => setDrawerOpen(false)}
                    className={`rounded-[2px] font-serif text-base tracking-[0.2em] uppercase text-espresso ${FOCUS_RING}`}
                  >
                    SLIDESOL
                  </Link>
                  <p className="text-[11px] text-ink-muted">Operations portal</p>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className={`inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-[4px] border border-transparent text-espresso hover:border-hairline hover:bg-alabaster transition-colors duration-150 ${FOCUS_RING}`}
                >
                  <X size={18} strokeWidth={1.5} />
                </button>
              </div>

              {renderNavLinks(() => setDrawerOpen(false))}
              {renderUtilityActions(() => setDrawerOpen(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Mobile & Tablet Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-hairline bg-studio px-4 sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="admin-mobile-drawer"
              className={`inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[4px] border border-hairline bg-alabaster text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
            >
              <Menu size={18} strokeWidth={1.5} />
            </button>
            <Link
              href="/admin"
              className={`rounded-[2px] font-serif text-base tracking-[0.2em] uppercase text-espresso whitespace-nowrap ${FOCUS_RING}`}
            >
              SLIDESOL
            </Link>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <span className="max-w-[140px] truncate text-xs text-ink-muted sm:max-w-xs">
              {activeNavItem.label}
            </span>
            <Link
              href="/"
              aria-label="View storefront"
              className={`inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[4px] border border-hairline text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
            >
              <ExternalLink size={16} strokeWidth={1.5} />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
