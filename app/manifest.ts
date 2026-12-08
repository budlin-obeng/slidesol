import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/lib/site-config";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SLIDESOL — Luxury Slippers & Lifestyle Slides",
    short_name: "SLIDESOL",
    description: SITE_CONFIG.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#1F1814",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
