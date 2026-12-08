import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Phone, MessageCircle, Truck, RotateCcw, Camera } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site-config";

const CLIENT_SERVICES_DESCRIPTION =
  "Reach SLIDESOL Client Services for sizing guidance, Ghana Speedaf dispatch, international DHL inquiries, and slipper care.";

export const metadata: Metadata = {
  title: "Client Services",
  description: CLIENT_SERVICES_DESCRIPTION,
  alternates: {
    canonical: "/client-services",
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "Client Services | SLIDESOL",
    description: CLIENT_SERVICES_DESCRIPTION,
    url: `${SITE_CONFIG.url}/client-services`,
    images: [
      {
        url: "/images/editorial/hero-poster.jpg",
        alt: "SLIDESOL Client Services",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Client Services | SLIDESOL",
    description: CLIENT_SERVICES_DESCRIPTION,
    images: ["/images/editorial/hero-poster.jpg"],
  },
};

export default function ClientServicesPage() {
  const whatsappUrl = `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
    "Hello SLIDESOL Client Services, I need assistance with an order or sizing inquiry."
  )}`;

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="border-b border-hairline pb-6 sm:pb-8">
        <p className="text-xs font-medium text-ink-muted">Assistance</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Client services
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-secondary tabular-nums">
          Our Accra client desk assists with slipper sizing, Speedaf and DHL delivery updates, and leather care Monday to Saturday, 9:00 AM – 7:00 PM GMT.
        </p>
      </div>

      <div className="mt-8 sm:mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        <div className="border border-hairline bg-studio p-5 sm:p-6">
          <MessageCircle size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">WhatsApp desk</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Direct sizing help and order follow-ups via{" "}
            <span className="tabular-nums">{SITE_CONFIG.contact.whatsappDisplay}</span>.
          </p>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-[44px] items-center text-xs font-medium text-espresso underline underline-offset-4 hover:text-coffee"
          >
            Message on WhatsApp
          </a>
        </div>

        <div className="border border-hairline bg-studio p-5 sm:p-6">
          <Mail size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">Email</h2>
          <p className="mt-2 text-sm text-ink-secondary break-words">
            Write to {SITE_CONFIG.contact.email} for returns, exchanges, or press inquiries.
          </p>
          <a
            href={`mailto:${SITE_CONFIG.contact.email}`}
            className="mt-4 inline-flex min-h-[44px] items-center text-xs font-medium text-espresso underline underline-offset-4 hover:text-coffee"
          >
            Send email
          </a>
        </div>

        <div className="border border-hairline bg-studio p-5 sm:p-6 sm:col-span-2 lg:col-span-1">
          <Phone size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">Telephone</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Speak with our Osu flagship desk on{" "}
            <a
              href={`tel:${SITE_CONFIG.contact.phone.replace(/[^+\d]/g, "")}`}
              className="tabular-nums text-espresso underline underline-offset-4 hover:text-coffee"
            >
              {SITE_CONFIG.contact.phone}
            </a>
            .
          </p>
          <p className="mt-4 text-xs text-ink-muted tabular-nums">{SITE_CONFIG.contact.hours}</p>
        </div>
      </div>

      <div className="mt-12 sm:mt-14 grid grid-cols-1 gap-6 sm:gap-8 border-t border-hairline pt-10 sm:pt-12 lg:grid-cols-3">
        <div className="border border-hairline bg-beige/40 p-6 sm:p-8">
          <Camera size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">
            Foot size scanner
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Capture your bare foot on an A4 sheet or beside a card to calculate your exact centimeter length and SLIDESOL EU size locally in your browser.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
            <Link href="/fit-finder" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee">
              Open foot scanner
            </Link>
          </div>
        </div>

        <div className="border border-hairline bg-beige/40 p-6 sm:p-8">
          <Truck size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">
            Order tracking &amp; delivery
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary tabular-nums">
            Follow every Speedaf Ghana or DHL Express shipment across all 10 fulfillment milestones using your order number.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
            <Link href="/track" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee">
              Track an order
            </Link>
            <Link href="/ghana-delivery" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              Ghana delivery
            </Link>
            <Link href="/faq" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              FAQ
            </Link>
            <Link href="/legal/delivery-policy" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              Delivery policy
            </Link>
          </div>
        </div>

        <div className="border border-hairline bg-beige/40 p-6 sm:p-8">
          <RotateCcw size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso tabular-nums">
            14-day returns &amp; size exchanges
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Unworn slippers in original dust bag and packaging can be exchanged for another EU size or refunded to your Paystack channel.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
            <Link href="/account?tab=returns" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee">
              Start a return or exchange
            </Link>
            <Link href="/legal/returns-and-refunds" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              Returns policy
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
