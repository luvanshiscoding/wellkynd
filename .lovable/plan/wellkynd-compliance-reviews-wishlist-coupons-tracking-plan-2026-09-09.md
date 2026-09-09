# Wellkynd — Compliance, Reviews, Wishlist, Coupons & Tracking Plan

No code will be written until you approve.

## What already exists (verified in the codebase)

- Per-page titles, descriptions, canonical, Open Graph and Twitter tags via `src/lib/seo.ts`; sitemap route and `public/robots.txt` are present; favicon present.
- Custom 404 already wired (`notFoundComponent` in the root route).
- Product images already optimised (AVIF/WebP responsive sets).
- Legal pages exist at `/privacy`, `/terms`, `/refund`, `/shipping`.
- Checkout success page exists at `/checkout/success`.
- Server-side price authority already exists: a `checkout_intents` table plus server-side Razorpay order creation and signature verification.
- Newsletter subscribers table exists (email capture, no consent flag).

## What is missing

1. No marketing-consent flag or email on the customer profile record.
2. No add-to-cart / add-to-wishlist tracking events, no guest-to-account merge of those events.
3. No wishlist (no table, no heart button, no `/wishlist` page).
4. No star reviews (no table, no form, no display on product pages).
5. No first-purchase 10% popup and no `FIRST10` flow.
6. No coupon engine — no coupons table, no server validation, no "Apply coupon" at checkout.
7. Footer has no registered business name, address, support email/phone or grievance officer details.
8. Missing routes `/privacy-policy`, `/terms-of-service`, `/returns-refunds`, `/shipping-policy` (current pages use shorter paths).
9. No cookie consent banner and no consent gate on tracking.
10. No `/checkout/pending` or `/checkout/failed` status routes.
11. Robots.txt sitemap line is relative rather than an absolute URL (waiting on your domain).

## Step 1 — Data foundation and tracking

Database (new migration):

- `profiles`: add `email` (text) and `email_marketing_consent` (boolean, default false), backfilled from auth users; owner-only read/update.
- `tracking_events`: `id`, `user_id` (nullable), `guest_session_id`, `event_type` (`add_to_cart` / `add_to_wishlist`), `email`, `product_slug`, `template_id` (1–5, randomised server-side), `consent_granted`, `created_at`. Inserts only through a server function; no direct client writes.

App:

- `src/lib/tracking.functions.ts` — server functions `trackAddToCart` and `trackAddToWishlist`.
- `src/lib/tracking.ts` — client helper holding the guest session id in localStorage and refusing to fire unless cookie consent is "Accept All".
- Merge step: on sign-in and at checkout, attach prior guest events to the new user id (reusing the existing guest-cart merge point in `src/routes/auth.tsx`).

## Step 2 — Wishlist and star reviews

Database:

- `wishlists`: `id`, `user_id`, `product_slug`, `created_at`, unique per user+product, RLS owner-only, grants for `authenticated`.
- `reviews`: `id`, `user_id`, `product_slug`, `rating` (1–5 check), `title`, `body`, `created_at`, `updated_at`, unique `user_id + product_slug`. Public read; insert/update/delete only by the author. Optional verified-purchase flag derived from the user's orders.

App:

- `src/lib/wishlist.functions.ts`, `src/lib/reviews.functions.ts` (authenticated server functions).
- `src/components/wishlist-button.tsx` — heart toggle on product cards and product  detail.
- New route `src/routes/_authenticated/wishlist.tsx` — grid with "Move to cart" and "Remove".
- `src/components/review-form.tsx` and `src/components/review-list.tsx` — interactive 5-star input, average rating and count shown on `src/routes/products.$slug.tsx`, plus aggregate rating added to the existing product JSON-LD.

## Step 3 — First-purchase popup

- `src/components/first-purchase-modal.tsx`: intercepts the first Add to Cart / Add to Wishlist in a session when consent is false and no 30-day localStorage dismissal exists. Validated email field, "Claim My 10% Off", success state showing `FIRST10`, and the exact consent line you supplied.
- On submit: stores the email + consent through a server function (writes `email_marketing_consent = true` on the profile when signed in, and into the newsletter table otherwise), then resumes the blocked action.

## Step 4 — Coupon engine

Database:

- `coupons`: `code` (unique, upper-case), `type` (`percent` / `fixed`), `value`, `min_subtotal_inr`, `max_discount_inr`, `starts_at`, `expires_at`, `usage_limit`, `used_count`, `per_user_limit`, `first_order_only`, `active`.
- `coupon_redemptions`: coupon id, user id, order id, unique per user+coupon when limited.
- Both tables: no client access; read/write only through security-definer functions and the service role. Seeded with `FIRST10` (10%).

Server:

- `validateCoupon` server function returns only the discount preview.
- The existing Razorpay order creation is extended to re-validate the code, recompute subtotal/discount/shipping/total from database prices, and store the coupon on the intent — the client-sent amount is still never trusted.
- Redemption is recorded atomically at payment confirmation, and released if the order is refunded.

App:

- "Apply coupon" input in the checkout summary showing the discount line; invoice PDF and order records gain a discount row.

## Step 5 — Conversion controls and legal pages

- Unchecked newsletter opt-in checkbox on sign-up and on checkout.
- Footer: registered business name, physical address, support email, support phone, grievance officer name/email/phone — sourced from `src/lib/business.ts` (currently placeholders; I need the real values from you). No GSTIN or VAT anywhere.
- Routes: `/privacy-policy`, `/terms-of-service`, `/returns-refunds`, `/shipping-policy` become the canonical pages, with the current `/privacy`, `/terms`, `/refund`, `/shipping` kept as permanent redirects so existing links and search results keep working. Privacy policy gains a granular section on what is stored (account, orders, addresses, cart, wishlist, reviews, tracking events, cookies) and why.
- Sitemap updated to the new paths.

## Step 6 — Cookie banner

- `src/components/cookie-consent.tsx`: sticky bottom banner, privacy policy link, "Accept All" and "Decline". Choice stored in localStorage and exposed through a small context.
- Tracking hooks read that context and stay silent unless "Accept All" was chosen.

## Step 7 — Checkout status routes

- Audit checkout for any pre-ticked paid add-on (none found today; this becomes an explicit rule).
- New routes `/checkout/pending` and `/checkout/failed` with retry and support links; existing `/checkout/success` keeps the order confirmation and invoice view. Razorpay dismissal and failure handlers route to these instead of showing inline errors only.

## Technical notes

- All new tables get explicit `GRANT`s alongside RLS, matching the existing migration style.
- New files: `src/lib/tracking.ts`, `src/lib/tracking.functions.ts`, `src/lib/wishlist.functions.ts`, `src/lib/reviews.functions.ts`, `src/lib/coupons.functions.ts`, `src/components/wishlist-button.tsx`, `src/components/review-form.tsx`, `src/components/review-list.tsx`, `src/components/first-purchase-modal.tsx`, `src/components/cookie-consent.tsx`, `src/routes/_authenticated/wishlist.tsx`, four legal routes, two checkout status routes, and one SQL migration.
- Edited files: `src/routes/__root.tsx`, `src/routes/products.$slug.tsx`, `src/components/product-card.tsx`, `src/components/site-footer.tsx`, `src/routes/_authenticated/checkout.tsx`, `src/routes/auth.tsx`, `src/lib/razorpay.functions.ts`, `src/lib/seo.ts`, `src/routes/sitemap[.]xml.ts`, `src/lib/business.ts`.
- Suggested build order: Step 1 + 6 (data and consent) → Step 2 → Step 3 → Step 4 → Step 5 → Step 7.

## I need from you before Step 5

Registered business name, physical address, support email, support phone, and grievance officer name/email/phone. Everything else can proceed without them.

&nbsp;

I will tell step 5 later but the reviews should only be able to give by the buyers who are verified that they bought the product and also ensure not to make privacy policy tos and other routes if their shorter routes exist already basically it should have that page meant for that specified thing ni need for multiple page