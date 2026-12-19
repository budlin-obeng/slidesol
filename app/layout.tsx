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
    default: "SLIDESOL — Luxury Slippers & Lifestyle Slides in Ghana (Accra & Kumasi)",
    template: "%s | SLIDESOL",
  },
  description: SITE_CONFIG.tagline,
  applicationName: "SLIDESOL",
  category: "Footwear & Luxury Slippers",
  creator: "SLIDESOL",
  publisher: "SLIDESOL",
  keywords: [
    "SLIDESOL",
    "Slidesol Ghana",
    "luxury slippers Ghana",
    "slippers in Accra",
    "slippers in Kumasi",
    "leather slides Ghana",
    "lifestyle slides Accra",
    "men luxury slippers Ghana",
    "women luxury slippers Ghana",
    "unisex slides Ghana",
    "Ghanaian footwear brand",
    "buy slippers online Ghana",
    "Mobile Money slippers Ghana",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  verification: {
    ...(googleVerification ? { google: googleVerification } : {}),
    ...(bingVerification ? { other: { "msvalidate.01": bingVerification } } : {}),
  },
  openGraph: {
    type: "website",
    locale: "en_GH",
    siteName: "SLIDESOL",
    title: "SLIDESOL — Luxury Slippers & Lifestyle Slides in Ghana",
    description: SITE_CONFIG.tagline,
    url: SITE_CONFIG.url,
    images: [
      {
        url: "/images/editorial/hero-poster.jpg",
        width: 1600,
        height: 900,
        alt: "SLIDESOL — Luxury Slippers & Lifestyle Slides in Accra and Kumasi, Ghana",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SLIDESOL — Luxury Slippers & Lifestyle Slides in Ghana",
    description: SITE_CONFIG.tagline,
    images: ["/images/editorial/hero-poster.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const primaryStore = SITE_CONFIG.stores[0];
  const siteGraphJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Organization", "OnlineStore"],
        "@id": `${SITE_CONFIG.url}/#organization`,
        name: SITE_CONFIG.name,
        alternateName: ["Slidesol", "SLIDESOL Ghana"],
        url: SITE_CONFIG.url,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_CONFIG.url}/icon.svg`,
        },
        image: `${SITE_CONFIG.url}/images/editorial/hero-poster.jpg`,
        description: SITE_CONFIG.tagline,
        email: SITE_CONFIG.contact.email,
        telephone: SITE_CONFIG.contact.phone,
        currenciesAccepted: "GHS, USD, GBP, EUR",
        paymentAccepted:
          "Paystack, MTN Mobile Money, Telecel Cash, AT Money, Visa, Mastercard",
        priceRange: "GHS",
        areaServed: [
          { "@type": "Country", name: "Ghana" },
          { "@type": "Place", name: "Worldwide" },
        ],
        knowsAbout: [
          "Luxury slippers",
          "Leather lifestyle slides",
          "Ghanaian footwear",
          "Foot size measurement",
          "Accra and Kumasi footwear boutiques",
        ],
        sameAs: [SITE_CONFIG.social.instagram, SITE_CONFIG.social.tiktok],
        contactPoint: [
          {
            "@type": "ContactPoint",
            contactType: "customer service",
            telephone: SITE_CONFIG.contact.phone,
            email: SITE_CONFIG.contact.email,
            areaServed: ["GH", "NG", "GB", "US"],
            availableLanguage: ["English"],
          },
        ],
        address: {
          "@type": "PostalAddress",
          streetAddress: primaryStore.address,
          addressLocality: primaryStore.city,
          addressRegion: primaryStore.region,
          postalCode: primaryStore.ghanaPostGps,
          addressCountry: "GH",
        },
        department: SITE_CONFIG.stores.map((store) => ({
          "@type": ["ShoeStore", "LocalBusiness"],
          "@id": `${SITE_CONFIG.url}/stores#${store.id}`,
          name: store.name,
          url: `${SITE_CONFIG.url}/stores`,
          telephone: store.phone,
          openingHours: store.hours,
          address: {
            "@type": "PostalAddress",
            streetAddress: store.address,
            addressLocality: store.city,
            addressRegion: store.region,
            postalCode: store.ghanaPostGps,
            addressCountry: "GH",
          },
          geo: {
            "@type": "GeoCoordinates",
            latitude: store.coordinates.lat,
            longitude: store.coordinates.lng,
          },
        })),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_CONFIG.url}/#website`,
        url: SITE_CONFIG.url,
        name: SITE_CONFIG.name,
        description: SITE_CONFIG.tagline,
        inLanguage: "en-GH",
        publisher: {
          "@id": `${SITE_CONFIG.url}/#organization`,
        },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_CONFIG.url}/collections/all?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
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
        <link
          rel="alternate"
          type="text/markdown"
          href="/llms.txt"
          title="SLIDESOL LLMs.txt"
        />
      </head>
      <body className="bg-alabaster text-espresso font-sans antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(siteGraphJsonLd) }}
        />
        <AnalyticsScript />
        <ClerkWrapper>
          <StoreProvider>{children}</StoreProvider>
        </ClerkWrapper>
      </body>
    </html>
  );
}
