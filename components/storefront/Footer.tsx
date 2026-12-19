import React from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/lib/site-config";

export function Footer() {
  return (
    <footer className="border-t border-alabaster/15 bg-espresso text-alabaster print:hidden">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-20 lg:px-10 lg:py-24">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-12">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link
              href="/"
              className="inline-flex min-h-[44px] lg:min-h-0 items-center font-serif text-2xl tracking-[0.22em] uppercase text-alabaster"
            >
              SLIDESOL
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-alabaster/80">
              Luxury slippers, stocked in Accra &amp; Kumasi. Delivery in Ghana and worldwide.
            </p>
            <p className="pt-1 text-xs text-alabaster/60">
              Pay in GHS via Paystack (MoMo, Visa, Mastercard).
            </p>
          </div>

          {/* 3 Calm, Balanced 4-Link Columns */}
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-3 lg:col-span-8 lg:gap-12">
            {/* Shop */}
            <div className="space-y-3">
              <h3 className="text-xs font-medium text-alabaster/60">Shop</h3>
              <ul className="space-y-1 text-sm text-alabaster/80">
                <li>
                  <Link
                    href="/collections/new-in"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    New in
                  </Link>
                </li>
                <li>
                  <Link
                    href="/collections/women"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Women
                  </Link>
                </li>
                <li>
                  <Link
                    href="/collections/men"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Men
                  </Link>
                </li>
                <li>
                  <Link
                    href="/collections/all"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    All slippers
                  </Link>
                </li>
              </ul>
            </div>

            {/* Maison */}
            <div className="space-y-3">
              <h3 className="text-xs font-medium text-alabaster/60">Maison</h3>
              <ul className="space-y-1 text-sm text-alabaster/80">
                <li>
                  <Link
                    href="/our-story"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Our story
                  </Link>
                </li>
                <li>
                  <Link
                    href="/stores"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Store locator
                  </Link>
                </li>
                <li>
                  <Link
                    href="/fit-finder"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Size &amp; fit finder
                  </Link>
                </li>
                <li>
                  <Link
                    href="/account"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    My account
                  </Link>
                </li>
              </ul>
            </div>

            {/* Client care */}
            <div className="space-y-3">
              <h3 className="text-xs font-medium text-alabaster/60">Client care</h3>
              <ul className="space-y-1 text-sm text-alabaster/80">
                <li>
                  <Link
                    href="/ghana-delivery"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Ghana delivery
                  </Link>
                </li>
                <li>
                  <Link
                    href="/track"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Track order
                  </Link>
                </li>
                <li>
                  <Link
                    href="/faq"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link
                    href="/client-services"
                    className="flex min-h-[44px] items-center lg:inline-flex lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
                  >
                    Contact us
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Compact Single-Row Legal & Social Bottom Hairline Strip */}
        <div className="mt-14 sm:mt-16 flex flex-col gap-5 border-t border-alabaster/15 pt-8 text-xs text-alabaster/60 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <p suppressHydrationWarning className="tabular-nums text-alabaster/80">
              © {new Date().getFullYear()} SLIDESOL. Accra &amp; Kumasi, Ghana.
            </p>
            <nav aria-label="Legal policies" className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <Link
                href="/legal/delivery-policy"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Delivery
              </Link>
              <Link
                href="/legal/returns-and-refunds"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Returns
              </Link>
              <Link
                href="/legal/payment-policy"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Payments
              </Link>
              <Link
                href="/legal/privacy-policy"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Privacy
              </Link>
              <Link
                href="/legal/terms-and-conditions"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Terms
              </Link>
              <Link
                href="/legal/cookie-policy"
                className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
              >
                Cookies
              </Link>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 shrink-0">
            <a
              href={SITE_CONFIG.social.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
            >
              Instagram {SITE_CONFIG.social.instagramHandle}
            </a>
            <a
              href={SITE_CONFIG.social.tiktok}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center lg:min-h-0 lg:py-1 hover:text-alabaster transition-colors duration-150"
            >
              TikTok {SITE_CONFIG.social.tiktokHandle}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
