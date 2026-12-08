"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

const CONSENT_KEY = "slidesol_cookie_consent_v1";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  function choose(level: "essential" | "all") {
    try {
      localStorage.setItem(CONSENT_KEY, level);
      window.dispatchEvent(new CustomEvent("slidesol:cookie-consent", { detail: level }));
    } catch {
      // ignore
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 border border-hairline bg-alabaster/98 backdrop-blur-xs text-espresso sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[420px] lg:left-1/2 lg:right-auto lg:-translate-x-1/2 lg:w-[460px] print:hidden"
    >
      <div className="flex flex-col gap-3.5 p-4 sm:p-5">
        <p className="text-xs leading-relaxed text-ink-secondary">
          SLIDESOL uses essential session storage for your shopping bag, currency preview, and saved fit profile, plus optional analytics to improve storefront performance. Read our{" "}
          <Link
            href="/legal/cookie-policy"
            className="text-espresso underline underline-offset-4 hover:text-coffee"
          >
            cookie policy
          </Link>
          .
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => choose("essential")}
            className="h-11 flex-1 sm:flex-initial border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => choose("all")}
            className="h-11 flex-1 sm:flex-initial bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}
