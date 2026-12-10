"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";

const TRACKED_METRICS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);

interface NavigatorConnection {
  effectiveType?: string;
}

interface NavigatorWithConnection extends Navigator {
  connection?: NavigatorConnection;
}

function hasAnalyticsConsent(): boolean {
  try {
    return (
      localStorage.getItem("slidesol_cookie_consent_v1") === "all" ||
      localStorage.getItem("slidesol_cookie_consent") === "accepted"
    );
  } catch {
    return false;
  }
}

function getConnectionType(): string {
  if (typeof navigator === "undefined") return "unknown";
  const conn = (navigator as NavigatorWithConnection).connection;
  return typeof conn?.effectiveType === "string" && conn.effectiveType.trim()
    ? conn.effectiveType.trim()
    : "unknown";
}

export function WebVitalsReporter() {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname || "/");

  useEffect(() => {
    pathnameRef.current = pathname || "/";
  }, [pathname]);

  useReportWebVitals((metric) => {
    if (!TRACKED_METRICS.has(metric.name)) return;
    if (!hasAnalyticsConsent()) return;

    const currentPath =
      (typeof window !== "undefined" && window.location?.pathname) ||
      pathnameRef.current ||
      "/";

    const payload = JSON.stringify({
      name: metric.name,
      value: Number.isFinite(metric.value) ? metric.value : 0,
      rating: metric.rating || "good",
      pathname: currentPath.slice(0, 200),
      connection: getConnectionType().slice(0, 32),
    });

    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([payload], { type: "application/json" });
        const queued = navigator.sendBeacon("/api/telemetry/vitals", blob);
        if (queued) return;
      }

      void fetch("/api/telemetry/vitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).catch(() => {
        // Never disrupt user browsing on telemetry failure
      });
    } catch {
      // Ignore telemetry errors
    }
  });

  return null;
}
