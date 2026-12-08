# SLIDESOL — Luxury Slippers E-Commerce Platform

Production-ready luxury slippers e-commerce web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and **MongoDB (Mongoose)**.

---

## Architecture Highlights

- **Visual Design & Craft:** Warm Alabaster (`#FAF8F5`), Soft Beige (`#EAE0D5`), Coffee Brown (`#6F4E37`), Dusty Brown (`#8C6D53`), Espresso Black (`#1F1814`), pure `#FFFFFF` studio product plates, `1px` `#D8CFC4` hairlines, `Cormorant Garamond` display headings, `Plus Jakarta Sans` UI with `tabular-nums`, and `[0.22, 1, 0.36, 1]` Framer Motion transitions.
- **Storefront (`/app/(storefront)`):**
  - Full-screen campaign hero with `<video>` loop slot (`/public/videos/hero.mp4`) and instant editorial poster fallback.
  - Collections & filterable catalog (`/collections/[slug]`) with Category, Size, Color, Style, Price Range, In-Stock filter, and Sort controls.
  - Portrait `3:4` PDP (`/product/[slug]`) with Speaker/Side/Top views, color swatches, EU/US size selector, low-stock indicator, WhatsApp inquiry link, Size & Foot-Measuring Guide modal, accordions, Recently Viewed (`localStorage`), and Related Slippers.
  - Ghana & International Checkout (`/checkout`) with dynamic **Speedaf** (Ghana Regions + Landmark / GhanaPost GPS, no mandatory ZIP) vs **DHL Express** (International zones + customs notice) and **Paystack** GHS payment (MTN MoMo, Telecel Cash, AT Money, Visa, Mastercard) + `/api/paystack/verify` and HMAC SHA-512 `/api/webhooks/paystack` with atomic inventory decrement.
  - Unified 10-stage Order Tracking (`/track`) + modular `/api/webhooks/dhl` and `/api/webhooks/speedaf` stubs.
  - Customer Portal (`/account` — `My SLIDESOL`), Client Services (`/client-services`), Store Locator (`/stores`), Our Story (`/our-story`), and all 6 legal policy pages (`/legal/[slug]`).
- **Protected Admin Portal (`/app/admin`):**
  - Sales Reports (Daily / Monthly / Total GHS revenue, 7-day chart, best-selling slippers).
  - Products Manager (CRUD, `SLD-XXX` codes, Cloudinary portrait upload or direct URLs, variants & stock).
  - Orders & Unified 10-Stage Tracking Manager (Paystack confirmation, Speedaf/DHL tracking assignment, stage advancement triggering pluggable Email/SMS notifications).
  - Inventory & Low-Stock Monitor (per-size/color stock matrix, low/zero stock filters, inline stock edits).
  - Discounts & 10% Birthday Promotions + Returns & Exchanges queue.
- **SEO & Technical Standards:** Auto-generated `/sitemap.xml` and `/robots.txt`, plus `Organization`, `Product`, and `BreadcrumbList` JSON-LD structured data.

---

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set at least `MONGODB_URI`, `JWT_SECRET`, and your Paystack test/live keys:
   ```bash
   cp .env.example .env.local
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```

4. **Seed MongoDB with 6 luxury slipper models, admin account, discount codes, and sample orders:**
   Visit `http://localhost:3000/api/seed` (or click **Initialize database** on `/admin/login`).

   Default seeded credentials:
   - **Admin:** `admin@slidesol.com` / `SlidesolAdmin2026!`
   - **Sample Client:** `abena@example.com` / `SlidesolClient2026!`
   - **Sample Tracking Orders:** `SLD-2026-1042` (`abena@example.com`) and `SLD-2026-1088` (`kwame@example.com`)
   - **Sample Discount Codes:** `SLIDESOL10` (10%), `ATELIER15` (15%)

5. **Swap in your campaign video & real product photography:**
   - Drop your compressed 6–10s hero campaign video at `public/videos/hero.mp4`.
   - Upload real `3:4` Speaker, Side, and Top photos via **Admin → Products** (Cloudinary) or replace files in `public/images/products/`.
