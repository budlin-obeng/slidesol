"use client";

import React, { useEffect, useState } from "react";
import Script from "next/script";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID || "";
const CONSENT_KEY = "slidesol_cookie_consent_v1";

export function AnalyticsScript() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!GA_ID) return;
    const sync = () => {
      try {
        setAllowed(localStorage.getItem(CONSENT_KEY) === "all");
      } catch {
        setAllowed(false);
      }
    };
    sync();
    window.addEventListener("slidesol:cookie-consent", sync);
    return () => window.removeEventListener("slidesol:cookie-consent", sync);
  }, []);

  if (!GA_ID || !allowed) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`}
        strategy="afterInteractive"
      />
      <Script id="slidesol-ga4" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${GA_ID.replace(/[^A-Za-z0-9-_]/g, "")}', { anonymize_ip: true });`}
      </Script>
    </>
  );
}
