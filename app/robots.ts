import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-config";

const DISALLOW_PATHS = [
  "/admin",
  "/api",
  "/account",
  "/checkout",
  "/reset-password",
  "/sign-in",
  "/sign-up",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: [
          "Googlebot",
          "Bingbot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Claude-Web",
          "Applebot",
          "Google-Extended",
        ],
        allow: "/",
        disallow: DISALLOW_PATHS,
      },
    ],
    host: SITE_CONFIG.url,
    sitemap: `${SITE_CONFIG.url}/sitemap.xml`,
  };
}
