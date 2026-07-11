# Auth, Profile, Checkout Address & Cart Sync

## 1. Auth setup

- Enable Google social auth via the managed provider (email/password already available). No phone auth for login.
- Scaffold Lovable auth email templates (branded) for signup confirmation, magic-link OTP, password recovery, email-change.
- New public `/auth` route with three tabs:
  - **Password** — email + password sign in / sign up.
  - **Email code** — email → 6-digit OTP (Supabase `signInWithOtp`).
  - **Continue with Google** — one-tap OAuth via `lovable.auth.signInWithOAuth`.
- `redirect_uri` = `window.location.origin/auth/callback`. A public `/auth/callback` route waits for the session, then navigates to the saved `?next=` path (defaults to `/`).
- Site remains fully public. No routes are gated except the profile/orders/checkout-address surfaces described below (placed under the integration-managed `_authenticated/` layout).

## 2. Profile & session UI

- Header: replace the static "Orders" link with a right-side **avatar button**.
  - Signed out → "Sign in" pill (links to `/auth?next=<current>`).
  - Signed in → avatar (initials fallback) with dropdown: **Profile**, **My orders**, **Sign out**.
- Root wires `supabase.auth.onAuthStateChange` once, filters to `SIGNED_IN | SIGNED_OUT | USER_UPDATED`, calls `router.invalidate()` (and query invalidation only when a session exists). Sign-out follows the cancel → clear → signOut → navigate("/auth") hygiene.
- New `_authenticated/profile.tsx`:
  - Edit **full name**, **avatar URL**, **phone** (stored on profile, not used for login).
  - Change **email** (Supabase `updateUser({ email })` — sends confirm link).
  - Change **password** (`updateUser({ password })`, requires current session).
  - Save default **shipping address** (single, editable).
- `_authenticated/orders.tsx` — the existing orders page moves under the auth layout so it requires sign-in.

## 3. Checkout with address & policy step

- Cart page "Checkout" button behavior:
  - **Not signed in** → redirect to `/auth?next=/checkout`.
  - **Signed in** → go to new `/checkout` route (under `_authenticated/`).
- New `/checkout` page:
  - **Address form** (name, phone, line1, line2, city, state, pincode, country) — pre-filled from saved default address if any. Zod validation.
  - Panels showing **estimated delivery** (3–7 business days), free shipping threshold, refund policy summary with links to `/shipping` and `/refund`.
  - "Continue to payment" button → saves/updates the default address (upsert to `addresses` table), then opens Razorpay with existing `createRazorpayOrder` / `verifyRazorpayPayment` flow (moved from cart page into checkout page). Order saved locally + address remains for next time.

## 4. Guest cart sync on login

- New `user_carts` table (one row per user, JSONB items).
- On `SIGNED_IN`, `CartProvider` merges the local guest cart with the server cart (sum quantities per slug), writes the merged cart back to Supabase, and hydrates local state.
- While signed in, cart mutations debounce-write to `user_carts` so it follows the user across devices.
- Signed-out behavior is unchanged (localStorage only). Sign-out does NOT wipe the local cart.
- Search history was not tracked previously — out of scope for this change (per clarifying answer).

## 5. Database migration

Tables (all in `public`, RLS enabled, correct grants):

- `profiles` — `id uuid PK → auth.users(id) ON DELETE CASCADE`, `full_name`, `avatar_url`, `phone`. Auto-created via `on_auth_user_created` trigger. RLS: user can select/update own row.
- `addresses` — `id`, `user_id → auth.users`, `full_name`, `phone`, `line1`, `line2`, `city`, `state`, `postal_code`, `country`, `is_default bool`. Unique partial index `(user_id) WHERE is_default`. RLS: owner-only CRUD.
- `user_carts` — `user_id PK → auth.users`, `items jsonb`, `updated_at`. RLS: owner-only CRUD.
- Standard `updated_at` trigger + `handle_new_user` trigger creating a profile from `raw_user_meta_data` (name, avatar from Google).

## Files (new)

- `src/routes/auth.tsx`, `src/routes/auth.callback.tsx`
- `src/routes/_authenticated/route.tsx` (integration-managed shape)
- `src/routes/_authenticated/profile.tsx`
- `src/routes/_authenticated/orders.tsx`, `src/routes/_authenticated/orders.$id.tsx` (move existing)
- `src/routes/_authenticated/checkout.tsx`
- `src/lib/auth.ts` (client helpers), `src/lib/profile.functions.ts`, `src/lib/addresses.functions.ts`, `src/lib/cart-sync.functions.ts`
- `src/components/user-menu.tsx`

## Files (edited)

- `src/components/site-header.tsx` — avatar menu, drop "Orders" nav item.
- `src/lib/cart.tsx` — sync on auth change, remove/reuse checkout redirect.
- `src/routes/cart.tsx` — Razorpay flow moves to `/checkout`; button just routes.
- `src/routes/products.$slug.tsx` — "Buy now" routes through `/auth?next=/checkout` when signed out.
- `src/start.ts` — append `attachSupabaseAuth` middleware if not already.
- Remove old `src/routes/orders.tsx` and `src/routes/orders.$id.tsx` after moving.

## Notes

- Phone is collected on the profile & address forms only, never used as a login credential.
- Nothing on the public site becomes gated except the four new authenticated surfaces (profile, orders, order detail, checkout).
- Order records remain per-device in `localStorage` (unchanged) — orders sync is out of scope for this pass.
