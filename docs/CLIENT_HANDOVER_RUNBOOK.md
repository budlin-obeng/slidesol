# SLIDESOL — Client & Production Handover Runbook

Concise operational checklist for launching, verifying, and running SLIDESOL in production.

---

## 1. Production Go-Live Key Switch Checklist

Complete in Vercel/hosting environment settings before pointing `slidesol.com` DNS live:

- [ ] **Clerk (Live Instance):** Switch `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live_*`) and `CLERK_SECRET_KEY` (`sk_live_*`). Set `CLERK_WEBHOOK_SECRET` for user sync. Enforce **MFA** on all `ADMIN_EMAILS` accounts in Clerk Dashboard.
- [ ] **Paystack (Live Mode):** Switch `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` (`pk_live_*`) and `PAYSTACK_SECRET_KEY` (`sk_live_*`). Register live webhook URL `https://slidesol.com/api/paystack/webhook` in Paystack Dashboard.
- [ ] **Resend (Email):** Verify `slidesol.com` DNS records (SPF, DKIM, DMARC) in Resend. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and `EMAIL_FROM=concierge@slidesol.com`.
- [ ] **Arkesel (SMS):** Fund live SMS wallet balance and confirm approved sender ID (`SLIDESOL`). Set `SMS_PROVIDER=arkesel`, `SMS_API_KEY`, and `SMS_SENDER_ID=SLIDESOL`.
- [ ] **Upstash Redis:** Provision production Redis database and set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for distributed rate limiting.
- [ ] **Cloudflare Turnstile:** Create production widget for `slidesol.com` and set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- [ ] **Production Guards & Cron:** Set `STRICT_PRODUCTION_KEYS=true`, generate a 32+ char `CRON_SECRET`, set `OPS_ALERT_WEBHOOK_URL` for Slack/Discord alerts, and confirm `NEXT_PUBLIC_SITE_URL=https://slidesol.com`.
- [ ] **Database Indexes:** Run `npx tsx scripts/ensure-indexes.ts` against the production MongoDB Atlas URI before opening traffic.

---

## 2. Ghana Real-Device UAT Checklist

Run these checks on physical devices on Ghana mobile networks prior to public announcement:

- [ ] **Android Chrome (360px viewport, 4G/3G):** Browse catalog, filter sizes, open cart drawer, complete checkout flow without horizontal overflow or stalled spinners.
- [ ] **iPhone Safari (390px viewport):** Verify sticky CTAs, safe-area bottom spacing, and Apple/Safari input zoom behavior at checkout.
- [ ] **In-App WebViews (WhatsApp & Instagram):** Open a product link from WhatsApp chat and Instagram bio; verify images load, size selection works, and Paystack popup/redirect completes cleanly.
- [ ] **Foot Scanner Fallback:** Test camera permission grant and denial; confirm native file/camera upload fallback works smoothly on low-light Android devices.
- [ ] **Live Payment Smoke Test + Refund:** Execute one real low-value transaction via **MTN MoMo** (or **Telecel Cash**), confirm order status updates to `Paid` via webhook and SMS/email fires, then issue a full refund from Paystack Dashboard and verify reversal handling.

---

## 3. Daily Founder Operations

- **Adding New Products:** Open `/admin/products` → **Add Product**. Upload crisp **3:4 aspect ratio** studio photos (JPG/WebP via Cloudinary upload). Set GHS price, collection, and initial EU 37–45 stock counts.
- **Adjusting Stock on Phone:** Open `/admin/products` on mobile, tap the product, update individual **EU 37–45** size quantities, and save. Zero-stock sizes automatically show as sold out and enable Back-in-Stock alerts.
- **Sharing Drops to WhatsApp Status:** Copy the live product URL (`https://slidesol.com/products/<slug>`) and post with a 3:4 studio shot; Open Graph metadata renders the product preview card automatically.
- **Handling Critical Alerts:**
  - **`"Oversold"` alert:** Two buyers checked out the last pair simultaneously. Check `/admin/orders`, contact the second customer immediately via WhatsApp/phone to offer an alternate colorway, restock ETA, or full Paystack refund.
  - **`"Payment reversed — do not ship"` alert:** A chargeback or MoMo reversal occurred. **Hold dispatch immediately**, mark the order cancelled/flagged in `/admin/orders`, and submit delivery/order evidence in Paystack if already shipped.
- **Resending Failed SMS / Emails:** Open the order in `/admin/orders`, inspect the notification dispatch log, confirm Arkesel balance / Resend status, and trigger a manual resend or follow up directly via WhatsApp Business.

---

## 4. Emergency Key Rotation & Incident Response

If a secret is exposed, suspicious admin activity occurs, or a breach is suspected:

1. **Rotate Immediately (in order):**
   - Revoke & regenerate `PAYSTACK_SECRET_KEY`, `CLERK_SECRET_KEY`, `MONGODB_URI` database password, `JWT_SECRET`, `CRON_SECRET`, `RESEND_API_KEY`, `SMS_API_KEY`, and `UPSTASH_REDIS_REST_TOKEN`.
   - Redeploy production immediately after updating environment variables.
   - Revoke active admin sessions in Clerk Dashboard and audit recent `/admin` orders and payouts.
2. **Contain & Preserve Evidence:** Export hosting/access logs, Paystack webhook logs, and MongoDB audit timestamps before altering records.
3. **Regulatory Notification Deadlines:**
   - **Ghana Data Protection Act, 2012 (Act 843):** Notify the **Data Protection Commission (DPC)** and affected data subjects as soon as reasonably practicable upon confirming unauthorized access to personal data.
   - **UK / EU GDPR (for international customers):** Notify the relevant supervisory authority within **72 hours** of becoming aware of a personal data breach, and notify affected customers without undue delay if high risk.
