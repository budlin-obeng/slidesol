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
    <div className="mx-auto max-w-[1280px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="border-b border-hairline pb-8">
        <p className="text-xs font-medium text-ink-muted">Help</p>
        <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl lg:text-5xl">
          Client services
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-secondary tabular-nums">
          Reach our Accra team for sizing, delivery updates, or returns. Open Monday to Saturday, 9:00 AM – 7:00 PM GMT.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div className="border border-hairline bg-studio p-6 sm:p-7">
          <MessageCircle size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">WhatsApp</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Quick sizing and order help on{" "}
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

        <div className="border border-hairline bg-studio p-6 sm:p-7">
          <Mail size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">Email</h2>
          <p className="mt-2 text-sm text-ink-secondary break-words">
            Email {SITE_CONFIG.contact.email} for returns or questions.
          </p>
          <a
            href={`mailto:${SITE_CONFIG.contact.email}`}
            className="mt-4 inline-flex min-h-[44px] items-center text-xs font-medium text-espresso underline underline-offset-4 hover:text-coffee"
          >
            Send email
          </a>
        </div>

        <div className="border border-hairline bg-studio p-6 sm:p-7 sm:col-span-2 lg:col-span-1">
          <Phone size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">Phone</h2>
          <p className="mt-2 text-sm text-ink-secondary">
            Call our Osu desk on{" "}
            <a
              href={`tel:${SITE_CONFIG.contact.phone.replace(/[^+\d]/g, "")}`}
              className="inline-flex min-h-[44px] lg:min-h-0 items-center tabular-nums text-espresso underline underline-offset-4 hover:text-coffee"
            >
              {SITE_CONFIG.contact.phone}
            </a>
          </p>
          <p className="mt-3 text-xs text-ink-muted tabular-nums">{SITE_CONFIG.contact.hours}</p>
        </div>
      </div>

      <div className="mt-14 grid grid-cols-1 gap-8 border-t border-hairline pt-12 lg:grid-cols-3">
        <div className="border border-hairline bg-beige/40 p-6 sm:p-8">
          <Camera size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso">
            Foot scanner
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Take a quick photo of your foot on A4 paper or beside a card to find your exact EU size.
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
            Delivery &amp; tracking
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary tabular-nums">
            Track any Speedaf Ghana or DHL order using your order number.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
            <Link href="/track" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee">
              Track order
            </Link>
            <Link href="/ghana-delivery" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              Delivery rates
            </Link>
            <Link href="/faq" className="inline-flex min-h-[44px] items-center text-ink-secondary hover:text-espresso">
              FAQ
            </Link>
          </div>
        </div>

        <div className="border border-hairline bg-beige/40 p-6 sm:p-8">
          <RotateCcw size={18} strokeWidth={1.5} className="text-coffee" />
          <h2 className="mt-4 font-serif text-2xl text-espresso tabular-nums">
            14-day returns
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
            Exchange for another size or request a refund on unworn slippers in original packaging.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
            <Link href="/account?tab=returns" className="inline-flex min-h-[44px] items-center text-espresso underline underline-offset-4 hover:text-coffee">
              Start a return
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
