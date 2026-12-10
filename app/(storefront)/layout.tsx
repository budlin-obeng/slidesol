import React from "react";
import { Header } from "@/components/storefront/Header";
import { StoreDrawers } from "@/components/storefront/Drawers";
import { Footer } from "@/components/storefront/Footer";
import { CookieConsent } from "@/components/storefront/CookieConsent";
import { WebVitalsReporter } from "@/components/providers/WebVitalsReporter";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip bg-alabaster text-espresso">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-espresso focus:px-4 focus:py-2.5 focus:text-xs focus:font-medium focus:text-alabaster print:hidden"
      >
        Skip to main content
      </a>
      <Header />
      <StoreDrawers />
      <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">
        {children}
      </main>
      <Footer />
      <CookieConsent />
      <WebVitalsReporter />
    </div>
  );
}
