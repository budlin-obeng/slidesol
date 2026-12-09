import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ClerkWrapper } from "@/components/providers/ClerkWrapper";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { AnalyticsScript } from "@/components/providers/AnalyticsScript";
import { SITE_CONFIG } from "@/lib/site-config";
import { safeJsonLd } from "@/lib/safe-jsonld";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-cormorant",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jakarta",
  display: "swap",
});

const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "";
const bingVerification = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || "";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
  themeColor: "#FAF8F5",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: "SLIDESOL — Luxury Slippers & Lifestyle Slides",
    template: "%s | SLIDESOL",
  },
  description: SITE_CONFIG.tagline,
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
  },
  openGraph: {
    type: "website",
    siteName: "SLIDESOL",
    title: "SLIDESOL — Luxury Slippers & Lifestyle Slides",
    description: SITE_CONFIG.tagline,
    url: SITE_CONFIG.url,
    images: [
      {
        url: "/images/editorial/hero-poster.jpg",
        width: 1600,
        height: 900,
        alt: "SLIDESOL — Luxury Slippers",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SLIDESOL — Luxury Slippers & Lifestyle Slides",
    description: SITE_CONFIG.tagline,
    images: ["/images/editorial/hero-poster.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": ["Organization", "OnlineStore"],
    name: SITE_CONFIG.name,
    url: SITE_CONFIG.url,
    description: SITE_CONFIG.tagline,
    email: SITE_CONFIG.contact.email,
    telephone: SITE_CONFIG.contact.phone,
    currenciesAccepted: "GHS",
    paymentAccepted: "Paystack, MTN Mobile Money, Telecel Cash, AT Money, Visa, Mastercard",
    sameAs: [SITE_CONFIG.social.instagram, SITE_CONFIG.social.tiktok],
    address: {
      "@type": "PostalAddress",
      streetAddress: "14 Cantonments Road, Osu RE",
      addressLocality: "Accra",
      addressRegion: "Greater Accra",
      addressCountry: "GH",
    },
  };

  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${jakarta.variable}`}
      style={{ colorScheme: "light" }}
    >
      <head>
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light only" />
        <meta name="darkreader-lock" content="" />
      </head>
      <body className="bg-alabaster text-espresso font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }}
        />
        <AnalyticsScript />
        <ClerkWrapper>
          <StoreProvider>{children}</StoreProvider>
        </ClerkWrapper>
      </body>
    </html>
  );
}
