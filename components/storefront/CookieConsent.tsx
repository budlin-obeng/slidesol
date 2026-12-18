"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

const CONSENT_KEY = "slidesol_cookie_consent_v1";

export function CookieConsent() {
  const [needsConsent, setNeedsConsent] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) {
        setNeedsConsent(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!needsConsent) return;

    const onScroll = () => {
      if (window.scrollY > 120) {
        setHasScrolled(true);
      }
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [needsConsent]);

  function choose(level: "essential" | "all") {
    try {
      localStorage.setItem(CONSENT_KEY, level);
      window.dispatchEvent(new CustomEvent("slidesol:cookie-consent", { detail: level }));
    } catch {
      // ignore
    }
    setNeedsConsent(false);
  }

  if (!needsConsent || !hasScrolled) return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[35] mx-auto max-w-[540px] border border-hairline bg-alabaster text-espresso shadow-sm print:hidden"
    >
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5">
        <p className="text-xs leading-relaxed text-ink-secondary">
          We use cookies to improve your visit.{" "}
          <Link
            href="/legal/cookie-policy"
            className="text-espresso underline underline-offset-4 hover:text-coffee"
          >
            Learn more
          </Link>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => choose("essential")}
            className="h-11 flex-1 sm:flex-initial border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => choose("all")}
            className="h-11 flex-1 sm:flex-initial bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
