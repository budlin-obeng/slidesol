import React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";

export function Footer() {
  return (
    <footer className="border-t border-hairline bg-alabaster text-espresso print:hidden">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 sm:py-16 lg:px-10 lg:py-20">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-12">
          {/* Brand Column */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-4">
            <Link
              href="/"
              className="inline-flex min-h-[44px] sm:min-h-0 items-center font-serif text-2xl tracking-[0.22em] uppercase text-espresso"
            >
              SLIDESOL
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-ink-secondary">
              Imported luxury slippers curated for warm-climate ease and global travel. Stocked in Ghana for Speedaf nationwide delivery and DHL Express worldwide.
            </p>
            <div className="pt-2 text-xs text-ink-muted space-y-1">
              <p>Payments processed in GHS via Paystack</p>
              <p>MTN MoMo · Telecel Cash · AT Money · Visa · Mastercard</p>
            </div>
          </div>

          {/* Shop */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-medium text-ink-muted">Collections</h3>
            <ul className="space-y-0.5 sm:space-y-1 text-sm text-ink-secondary">
              <li>
                <Link href="/collections/new-in" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  New in
                </Link>
              </li>
              <li>
                <Link href="/collections/women" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Women
                </Link>
              </li>
              <li>
                <Link href="/collections/men" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Men
                </Link>
              </li>
              <li>
                <Link href="/collections/atelier-core" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Atelier Core
                </Link>
              </li>
              <li>
                <Link href="/collections/harmattan-resort" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Harmattan Resort
                </Link>
              </li>
            </ul>
          </div>

          {/* Client Services */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-medium text-ink-muted">Client services</h3>
            <ul className="space-y-0.5 sm:space-y-1 text-sm text-ink-secondary">
              <li>
                <Link href="/fit-finder" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Foot size scanner
                </Link>
              </li>
              <li>
                <Link href="/ghana-delivery" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Ghana delivery
                </Link>
              </li>
              <li>
                <Link href="/faq" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/track" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Track your order
                </Link>
              </li>
              <li>
                <Link href="/account" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  My SLIDESOL
                </Link>
              </li>
              <li>
                <Link href="/client-services" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Contact &amp; sizing care
                </Link>
              </li>
              <li>
                <Link href="/stores" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Store locator
                </Link>
              </li>
              <li>
                <Link href="/our-story" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Our story
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="sm:col-span-2 lg:col-span-3 space-y-3">
            <h3 className="text-xs font-medium text-ink-muted">Policies &amp; legal</h3>
            <ul className="grid grid-cols-1 gap-y-0.5 sm:grid-cols-2 sm:gap-y-1 lg:grid-cols-1 text-sm text-ink-secondary">
              <li>
                <Link href="/legal/delivery-policy" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Delivery policy
                </Link>
              </li>
              <li>
                <Link href="/legal/returns-and-refunds" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Returns &amp; refunds policy
                </Link>
              </li>
              <li>
                <Link href="/legal/payment-policy" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Payment policy
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy-policy" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link href="/legal/terms-and-conditions" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Terms &amp; conditions
                </Link>
              </li>
              <li>
                <Link href="/legal/cookie-policy" className="flex min-h-[44px] items-center sm:inline-flex sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150">
                  Cookie policy
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 sm:mt-16 flex flex-col gap-4 border-t border-hairline pt-6 sm:pt-8 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p suppressHydrationWarning className="tabular-nums">
            © {new Date().getFullYear()} SLIDESOL. Accra, Ghana.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a
              href={SITE_CONFIG.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150"
            >
              Instagram {SITE_CONFIG.social.instagramHandle}
            </a>
            <a
              href={SITE_CONFIG.social.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center sm:min-h-0 sm:py-1 hover:text-espresso transition-colors duration-150"
            >
              TikTok {SITE_CONFIG.social.tiktokHandle}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
