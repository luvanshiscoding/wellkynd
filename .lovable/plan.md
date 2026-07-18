# Address book + verified addresses + remove phone OTP

## What changes

**1. Database (one small migration to run in your Supabase SQL editor)**

Add three columns to `addresses` so we can save the map pin + a friendly label:

```sql
ALTER TABLE public.addresses
  ADD COLUMN IF NOT EXISTS latitude  double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision,
  ADD COLUMN IF NOT EXISTS label     text;
```

No RLS changes — existing policies on `addresses` already scope by `user_id`.

**2. Verified address enforcement**

- City / State / PIN / Country / Area stay read-only and are populated **only** from a Google Places selection or map-pin reverse geocode. Typing raw text into those fields is not possible.
- Save blocks unless `latitude` + `longitude` + all Google-filled fields are present, so no random / made-up addresses can be stored.
- Flat / Floor / Landmark remain manual (as in a delivery app).

**3. Address book UI (multiple saved addresses)**

- New shared `<AddressBook />` component used on both **Profile** and **Checkout**.
- Lists all saved addresses with:
  - Label chip (Home / Work / custom) + short summary
  - "Default" badge + "Set as default" action
  - Edit / Delete actions
  - "Add new address" opens the map + Places search + form
- Checkout: pick a saved address in one click, or add a new one inline; the selected one is used for the order.
- Profile: full manager — add / edit / delete / set default. No more "single default address" form.

**4. Remove phone OTP**

- Remove all OTP send / verify code + UI from `checkout.tsx` and `profile.tsx`.
- Phone is still required (typed in and saved with the address / profile), just no OTP step.
- `auth.tsx` email OTP for password reset is untouched.

## Files touched

- `src/components/address-book.tsx` (new) — list + selector
- `src/components/address-editor.tsx` (new) — map + Places autocomplete + form (extracted from current checkout)
- `src/routes/_authenticated/checkout.tsx` — replace inline address form with `<AddressBook />`, drop OTP, drop `phoneVerified` gate
- `src/routes/_authenticated/profile.tsx` — replace "Default shipping address" card with `<AddressBook />`, drop OTP
- `src/lib/addresses.ts` (new) — small helpers (compose/parse, verify, CRUD wrappers)

## Notes / assumptions

- Label options offered: **Home**, **Work**, **Other** (with free-text when Other is picked).
- Only one address can be `is_default = true` at a time — when a new default is set, others are cleared in the same transaction.
- Existing rows without lat/lng keep working (shown in list, but editing forces re-pinning on the map before saving).
- No change to Google Maps keys or connectors.

If any of this is off (e.g. you'd rather keep the single-address form on Profile and only add the book on Checkout, or want different label options), tell me and I'll adjust before touching code.
