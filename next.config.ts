import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";
// Must match isStrictProductionMode() in lib/auth.ts (opt-in only).
const isStrictProd = process.env.STRICT_PRODUCTION_KEYS === "true";
const allowClerkDevDomain = !isStrictProd;

function normalizeHost(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/\$+$/, "")
    .toLowerCase();
  if (
    !cleaned ||
    !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
      cleaned
    )
  ) {
    return null;
  }
  return cleaned;
}

function getClerkFrontendOrigin(): string {
  const explicitDomain = process.env.NEXT_PUBLIC_CLERK_DOMAIN;
  if (explicitDomain) {
    const host = normalizeHost(explicitDomain);
    if (host) {
      const fapiHost =
        host.startsWith("clerk.") || host.split(".").length > 2
          ? host
          : `clerk.${host}`;
      return `https://${fapiHost}`;
    }
  }

  const pk = (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "").trim();
  const match = /^pk_(?:live|test)_(.+)$/.exec(pk);
  if (match?.[1]) {
    try {
      const decoded = Buffer.from(match[1], "base64").toString("utf8");
      const host = normalizeHost(decoded);
      if (host) {
        return `https://${host}`;
      }
    } catch {
      // ignore malformed publishable key
    }
  }

  return "";
}

function directive(
  name: string,
  ...sources: Array<string | false | null | undefined>
): string {
  const unique = Array.from(
    new Set(sources.filter((s): s is string => Boolean(s && s.trim())))
  );
  return `${name} ${unique.join(" ")}`;
}

const clerkOrigin = getClerkFrontendOrigin();

const contentSecurityPolicy = [
  "default-src 'self'",
  directive(
    "script-src",
    "'self'",
    "'unsafe-inline'",
    isDev && "'unsafe-eval'",
    clerkOrigin,
    allowClerkDevDomain && "https://*.clerk.accounts.dev",
    "https://*.clerk.com",
    "https://challenges.cloudflare.com",
    "https://js.paystack.co",
    "https://www.googletagmanager.com",
    "https://www.google-analytics.com"
  ),
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  directive(
    "img-src",
    "'self'",
    "data:",
    "blob:",
    clerkOrigin,
    "https://res.cloudinary.com",
    "https://img.clerk.com",
    "https://*.clerk.com",
    allowClerkDevDomain && "https://*.clerk.accounts.dev",
    "https://www.google-analytics.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://www.googletagmanager.com"
  ),
  "font-src 'self' data: https://fonts.gstatic.com",
  "media-src 'self' blob: data: https://res.cloudinary.com",
  directive(
    "connect-src",
    "'self'",
    clerkOrigin,
    allowClerkDevDomain && "https://*.clerk.accounts.dev",
    "https://*.clerk.com",
    "https://clerk-telemetry.com",
    "https://*.clerk-telemetry.com",
    "https://img.clerk.com",
    "https://*.protect.clerk.com:*",
    "https://api.paystack.co",
    "https://checkout.paystack.com",
    "https://res.cloudinary.com",
    "https://www.google-analytics.com",
    "https://region1.google-analytics.com",
    "https://*.google-analytics.com",
    "https://*.analytics.google.com",
    "https://www.googletagmanager.com"
  ),
  directive(
    "frame-src",
    "'self'",
    clerkOrigin,
    allowClerkDevDomain && "https://*.clerk.accounts.dev",
    "https://*.clerk.com",
    "https://challenges.cloudflare.com",
    "https://checkout.paystack.com",
    "https://js.paystack.co",
    "https://maps.google.com",
    "https://www.google.com"
  ),
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  directive(
    "form-action",
    "'self'",
    clerkOrigin,
    "https://checkout.paystack.com",
    allowClerkDevDomain && "https://*.clerk.accounts.dev",
    "https://*.clerk.com"
  ),
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "report-uri /api/security/csp-report",
].join("; ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: false,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
