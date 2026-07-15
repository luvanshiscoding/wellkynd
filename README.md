# Boutique Storefront

A modern e-commerce storefront built with TanStack Start, React 19, Tailwind CSS v4, and Supabase (Lovable Cloud). Ships with product browsing, cart & checkout, Razorpay payments, authentication, order history, an admin dashboard, an AI chat widget, and a newsletter signup.

## Tech Stack

- **Framework:** [TanStack Start](https://tanstack.com/start) v1 (React 19, SSR, file-based routing) on Vite 7
- **Styling:** Tailwind CSS v4 + shadcn/ui + Radix primitives
- **Backend:** Supabase (Postgres, Auth, RLS) — provisioned via Lovable Cloud
- **Payments:** Razorpay (server-verified signatures + webhook)
- **AI:** Lovable AI Gateway (chat widget)
- **Deployment target:** Cloudflare Workers (edge) via Nitro

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) ≥ 1.1 (or Node ≥ 20 with npm)
- A Supabase project
- (Optional) A Razorpay account for payments

### Install & Run

```bash
bun install
cp .env.example .env   # fill in your own values
bun run dev            # http://localhost:8080
```

### Build

```bash
bun run build          # production build
bun run preview        # preview the production build locally
```

## Environment Variables

See [`.env.example`](./.env.example) for the full list. Publishable keys prefixed with `VITE_` are safe to expose in the browser. **Secret keys (Razorpay secret, webhook secret, etc.) must never be committed** — set them in your hosting provider's dashboard.

## Database

SQL migrations live in [`supabase/`](./supabase/). Apply them with the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

## Project Structure

```
src/
  routes/          # File-based routes (pages + API)
    api/           # Server routes (webhooks, chat)
    _authenticated/# Auth-gated pages (checkout, orders, admin)
  components/      # UI components (shadcn/ui in ./ui)
  lib/             # Server functions (*.functions.ts), utilities
  integrations/    # Supabase client (auto-generated — do not edit)
  styles.css       # Tailwind v4 theme tokens
supabase/
  migrations/      # SQL migrations
```

## Security Notes

- Row Level Security is enabled on every public table; policies live alongside each migration.
- User roles are stored in a dedicated `user_roles` table and checked via a `SECURITY DEFINER` helper — never trusted from the client.
- The Razorpay webhook endpoint verifies HMAC signatures before processing any event.

## License

MIT — see [LICENSE](./LICENSE).