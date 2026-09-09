# Wellkynd — Final Production Deployment Guide

This document covers the end-to-end process of taking the current Wellkynd app from the Lovable preview to a live Vercel deployment with your own custom domain, plus every place you must swap `lovable.app` / `onboarding@resend.dev` values for your production domain.

> **Read this first:** The project currently builds for **Cloudflare Workers** through the `@lovable.dev/vite-tanstack-config` wrapper. If you deploy the current `vite.config.ts` to Vercel as-is, the build will emit Cloudflare/Wrangler artifacts and the site will not run. The steps below include the small config switch required for Vercel.

---

## 1. Pre-flight: run all database migrations

Your Supabase project must have every schema/RPC table applied before go-live. If you are using the Supabase CLI, files in `supabase/migrations/` are applied with:

```bash
supabase db push
```

If you are running SQL manually in the Supabase Dashboard (SQL Editor), run the following files **once** and in order. Do not run a migration file twice.

| Order | File | What it sets up |
|-------|------|-----------------|
| 1 | `supabase/migrations/20260711074409_d2c8343d-0fdd-47e7-816c-ed6404da3a35.sql` | Initial schema |
| 2 | `supabase/migrations/20260909050000_security_hardening.sql` | Security hardening RPCs/policies |
| 3 | `supabase/migrations/20260909060000_cancellation_attachments.sql` | Cancellation attachments |
| 4 | `supabase/production-setup.sql` | Seed data / production setup |
| 5 | `supabase/security-hardening.sql` | Extra hardening helpers |
| 6 | `supabase/invoice-emails.sql` | Invoice email claims table |
| 7 | `supabase/wishlist-reviews-coupons.sql` | Wishlist, reviews, coupons |
| 8 | `supabase/cash-on-delivery.sql` | Cash-on-delivery support |

> If you already applied earlier migrations through the CLI, only run the standalone `.sql` files that are newer than your last applied migration.

---

## 2. Export the repo to GitHub

1. In Lovable, push the project to a GitHub repository named `wellkynd` (or whatever you prefer).
2. Make sure `.env` and any local secret files are **not** committed. They are already ignored, but double-check with:
   ```bash
   git status
   ```
3. Keep the GitHub repo private until you are ready to go public.

---

## 3. Create the Vercel project

1. Go to [vercel.com](https://vercel.com) and create a new project.
2. Import the `wellkynd` GitHub repository.
3. Framework Preset: choose **TanStack Start** if Vercel auto-detects it, otherwise choose **Other**.
4. Build & Output settings:
   - **Build Command:** `bun install && bun run build`
   - **Output Directory:** leave empty (Nitro handles `.output`)
   - **Install Command:** `bun install`
5. Node Version: `22.x` (or the latest stable).

---

## 4. Switch the build from Cloudflare to Vercel

Because the current `vite.config.ts` is locked to the Lovable Cloudflare preset, create a second Vite config that uses standard TanStack Start + Nitro with the `vercel` preset.

Create `vite.vercel.config.ts` at the project root:

```ts
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { imagetools } from "vite-imagetools";
import tsconfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default defineConfig({
  plugins: [
    tailwindcss(),
    tsconfigPaths(),
    imagetools(),
    tanstackStart({ srcDirectory: "src" }),
    react(),
    nitro({ preset: "vercel" }),
  ],
});
```

Then change the Vercel **Build Command** to:

```bash
bun install && bunx vite --config vite.vercel.config.ts build
```

### Security headers on Vercel

`src/server.ts` is a Cloudflare Worker entry and is ignored by the standard Vercel build. To keep the same security headers, create `server/plugins/security.ts`:

```ts
import { defineNitroPlugin } from "nitropack/runtime";

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("beforeResponse", (event) => {
    event.node.res.setHeader("X-Content-Type-Options", "nosniff");
    event.node.res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    event.node.res.setHeader(
      "Content-Security-Policy",
      [
        "default-src 'self' https://*.supabase.co",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://maps.googleapis.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://maps.gstatic.com https://*.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://maps.googleapis.com https://api.groq.com",
        "frame-src 'self' https://api.razorpay.com",
        "frame-ancestors 'self'",
        "object-src 'none'",
        "base-uri 'self'",
      ].join("; "),
    );
    event.node.res.setHeader(
      "Permissions-Policy",
      "geolocation=(self), camera=(), microphone=(), payment=(self), interest-cohort=()",
    );
    event.node.res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  });
});
```

> The `frame-ancestors` list above removes Lovable preview origins because you are no longer running inside the Lovable iframe. Keep the preview origins only if you still actively use the Lovable editor preview in parallel.

---

## 5. Environment variables on Vercel

Add every variable below in **Project Settings → Environment Variables**. Mark server-only keys as **Sensitive** so they are not exposed to the browser.

| Variable | Example value | Type | Notes |
|----------|---------------|------|-------|
| `APP_URL` | `https://www.wellkynd.com` | Plain | Used server-side for canonical URLs |
| `VITE_APP_URL` | `https://www.wellkynd.com` | Plain | Same value, exposed to the browser |
| `SUPABASE_URL` | `https://your-project.supabase.co` | Plain | From Supabase project settings |
| `SUPABASE_PROJECT_ID` | `your-project-id` | Plain | From Supabase settings |
| `SUPABASE_PUBLISHABLE_KEY` | `your-publishable-anon-key` | Plain | Public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | `your-service-role-key` | **Sensitive** | Server-only |
| `VITE_SUPABASE_URL` | same as `SUPABASE_URL` | Plain | Exposed to browser |
| `VITE_SUPABASE_PROJECT_ID` | same as `SUPABASE_PROJECT_ID` | Plain | Exposed to browser |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | same as `SUPABASE_PUBLISHABLE_KEY` | Plain | Exposed to browser |
| `SESSION_SECRET` | 64-byte random string | **Sensitive** | For Supabase SSR cookie encryption |
| `GOOGLE_MAPS_API_KEY` | `AIza...` | **Sensitive** | Server-side geocoding |
| `VITE_GOOGLE_MAPS_BROWSER_KEY` | `AIza...` | Plain | Browser autocomplete/places |
| `VITE_GOOGLE_MAPS_TRACKING_ID` | (optional) | Plain | Analytics if enabled |
| `RAZORPAY_KEY_ID` | `rzp_test_...` or `rzp_live_...` | **Sensitive** | Server |
| `VITE_RAZORPAY_KEY_ID` | same as `RAZORPAY_KEY_ID` | Plain | Browser checkout |
| `RAZORPAY_KEY_SECRET` | `your-secret` | **Sensitive** | Server |
| `RAZORPAY_WEBHOOK_SECRET` | `whsec_...` | **Sensitive** | Server |
| `GROQ_API_KEY` | `gsk_...` | **Sensitive** | Kynd chat bot |
| `RESEND_API_KEY` | `re_...` | **Sensitive** | Invoice/refund emails |
| `INVOICE_FROM_EMAIL` | `support@wellkynd.com` | Plain | Sender for invoices |
| `ADMIN_BOOTSTRAP_SECRET` | (leave empty) | **Sensitive** | Only needed to claim the first admin |

> **Important:** `VITE_` variables are baked into the client bundle at build time. If you change them later, you must redeploy.

---

## 6. Connect your custom domain on Vercel

1. In Vercel, go to **Project Settings → Domains**.
2. Click **Add Domain** and enter `wellkynd.com` (replace with your domain).
3. Vercel will ask you to add DNS records at your registrar:
   - **Apex domain (`@` / `wellkynd.com`)**: `A` record → `76.76.21.21` [2](https://vercel.com/kb/guide/a-record-and-caa-with-vercel)
   - **www subdomain (`www.wellkynd.com`)**: `CNAME` record → `cname.vercel-dns.com`
4. Wait for DNS propagation (usually a few minutes, up to 48 hours).
5. Vercel automatically provisions an SSL certificate.
6. Set `www.wellkynd.com` or `wellkynd.com` as the **Primary Domain** in Vercel. The other one will redirect to it.

> If you prefer, you can also point your registrar’s nameservers to Vercel and manage DNS inside Vercel instead.

---

## 7. URL replacement checklist

After your domain is live, update the following providers so every callback, webhook, and email points to `https://www.wellkynd.com` (or your chosen primary domain).

### 7.1 Vercel / app environment
- [ ] `APP_URL` = `https://www.wellkynd.com`
- [ ] `VITE_APP_URL` = `https://www.wellkynd.com`
- [ ] Redeploy after changing either variable.

### 7.2 Supabase Auth
1. Go to **Authentication → URL Configuration**.
2. **Site URL:** `https://www.wellkynd.com`
3. **Redirect URLs:** add these lines (keep existing localhost/Lovable preview URLs for development):
   ```
   https://www.wellkynd.com/**
   https://wellkynd.vercel.app/**
   http://localhost:8080/**
   https://id-preview--*.lovable.app/**
   https://*.lovable.app/**
   ```

### 7.3 Google Cloud Console
1. **Google Maps Platform → Credentials → Your Maps API key:**
   - Add HTTP referrer restrictions:
     ```
     https://www.wellkynd.com/*
     https://wellkynd.vercel.app/*
     http://localhost:8080/*
     https://id-preview--*.lovable.app/*
     ```
   - Make sure **Maps JavaScript API**, **Places API**, and **Geocoding API** are enabled.
2. **Google Cloud Console → APIs & Services → OAuth 2.0:**
   - **Authorized JavaScript origins:** add
     ```
     https://www.wellkynd.com
     https://wellkynd.vercel.app
     http://localhost:8080
     https://id-preview--35280462-c756-41ef-8b6b-0bf9efdf53a3.lovable.app
     ```
   - **Authorized redirect URI:** keep exactly the Supabase callback
     ```
     https://oglocrkohjxgnprkgnwu.supabase.co/auth/v1/callback
     ```
   - Do **not** add the Vercel domain or your custom domain to the redirect URI field.

### 7.4 Razorpay
1. Go to **Settings → Webhooks**.
2. Add a webhook endpoint:
   ```
   https://www.wellkynd.com/api/public/razorpay-webhook
   ```
3. Recommended events for this store:
   - `payment.captured`
   - `payment.failed`
   - `order.paid`
   - `refund.created`
   - `refund.processed`
   - `refund.failed`
4. Copy the generated webhook secret into Vercel as `RAZORPAY_WEBHOOK_SECRET`.
5. When you are ready for real orders, switch from Test keys to Live keys in Razorpay and update `RAZORPAY_KEY_ID`, `VITE_RAZORPAY_KEY_ID`, and `RAZORPAY_KEY_SECRET`.

### 7.5 Resend (invoice / refund emails)
1. Go to [resend.com](https://resend.com) → **Domains**.
2. Add and verify `wellkynd.com` (Resend will give you DNS records to add at your registrar).
3. Create a sender such as `support@wellkynd.com`.
4. In Vercel, set:
   - `INVOICE_FROM_EMAIL` = `support@wellkynd.com`
   - `RESEND_API_KEY` = your Resend API key
5. Remove any reference to `onboarding@resend.dev` from production.

### 7.6 Business details in code
Open `src/lib/business.ts` and replace the placeholder values with your real registered details:

```ts
export const BUSINESS = {
  name: "Wellkynd",
  addressLines: [
    "Wellkynd Pvt Ltd",
    "123, Main Road",
    "New Delhi, Delhi 110001",
    "India",
  ],
  supportEmail: "support@wellkynd.com",
  supportPhone: "+91-98765-43210",
  gstRatePercent: 18,
} as const;
```

Also update the legal pages (`/privacy`, `/terms`, `/shipping`, `/refund`) with your real business address, contact, and policy details.

### 7.7 SEO / social metadata
- `src/routes/__root.tsx` and `src/lib/seo.ts` read the canonical URL from `VITE_APP_URL` / `APP_URL`. No code change is needed as long as those env vars are correct.
- Update any hardcoded social profile URLs (Instagram, Twitter, etc.) if you add them later.

---

## 8. Go-live smoke tests

After the first production deploy, verify each of these before announcing the site:

- [ ] `https://www.wellkynd.com` loads without console errors.
- [ ] `https://www.wellkynd.com/robots.txt` is reachable.
- [ ] `https://www.wellkynd.com/sitemap.xml` shows URLs starting with your domain.
- [ ] `/shop` loads product images quickly.
- [ ] Product detail page → Add to Cart → `/cart` → Checkout works.
- [ ] Sign up / sign in with email and Google works.
- [ ] Checkout with Razorpay test card succeeds and redirects to `/checkout/success`.
- [ ] An order confirmation + invoice PDF email arrives from `support@wellkynd.com`.
- [ ] COD option appears for orders under ₹5,000 and adds ₹99 fee.
- [ ] Placing a COD order creates an order with status `cod_pending`.
- [ ] Requesting cancellation (with reason + optional images) works from `/orders/:id`.
- [ ] Admin dashboard (`/admin`) loads and shows orders/users.
- [ ] Razorpay webhook dashboard shows successful deliveries.

---

## 9. Switching from Razorpay Test to Live

1. In Razorpay, switch to **Live Mode**.
2. Copy the **Live Key ID** and **Live Key Secret**.
3. Update Vercel environment variables:
   - `RAZORPAY_KEY_ID`
   - `VITE_RAZORPAY_KEY_ID`
   - `RAZORPAY_KEY_SECRET`
4. Create a new Live Mode webhook with the same URL and events.
5. Update `RAZORPAY_WEBHOOK_SECRET` in Vercel.
6. Redeploy.

---

## 10. Rollback plan

If anything breaks after go-live:

1. In Vercel, go to **Deployments** and click the previous successful deployment → **Promote to Production**.
2. If the issue is a bad environment variable, revert the value in **Project Settings → Environment Variables** and redeploy.
3. If a database migration caused the issue, restore from the most recent Supabase backup before re-applying the fixed migration.

---

## FAQ

**Will I lose any features when I move from Lovable preview to Vercel + my domain?**
No. Every feature (auth, cart, checkout, Razorpay, COD, invoices, wishlist, reviews, coupons, admin, Kynd chat) is environment-agnostic. You only need to update URLs, keys, and the sender domain.

**Do I need to keep the Lovable preview URLs in Supabase/Google after go-live?**
You can keep them so the Lovable editor preview and local development continue to work. Just make sure your production domain is added and set as the primary URL in Vercel.

**Why not just click “Publish” in Lovable?**
Lovable Publish deploys to Cloudflare Workers and gives you a `lovable.app` URL. This guide is for hosting on Vercel with your own domain, which is why the build config needs to change.

**Can I use the same Google Maps API key for both browser autocomplete and server geocoding?**
Yes. Use one key and put it in both `GOOGLE_MAPS_API_KEY` and `VITE_GOOGLE_MAPS_BROWSER_KEY`. If you add HTTP referrer restrictions, the browser key must list your domains; server-side geocoding does not send a referrer, so it will still work.

**What about the Supabase Resend SMTP integration?**
Supabase Resend SMTP only handles authentication emails (magic links, confirmations). Invoice and refund PDFs are sent directly through the Resend HTTP API using `RESEND_API_KEY`, which is why you must verify your own domain in Resend.

---

## Quick reference: files you must edit before going live

| File | What to change |
|------|----------------|
| `vite.vercel.config.ts` (create) | Standard TanStack Start + Nitro `vercel` preset |
| `server/plugins/security.ts` (create) | Security headers for Vercel |
| `src/lib/business.ts` | Real business name, address, email, phone |
| `src/routes/privacy.tsx` | Real privacy policy |
| `src/routes/terms.tsx` | Real terms of service |
| `src/routes/shipping.tsx` | Real shipping policy |
| `src/routes/refund.tsx` | Real refund/cancellation policy |
| Vercel Environment Variables | All keys/URLs listed in Section 5 |

---

*Last updated for the Wellkynd stack. Replace `wellkynd.com` with your actual domain everywhere before going live.*
