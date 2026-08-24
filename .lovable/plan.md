# SEO checklist audit — Wellkynd

## Already in place (verified)

| Item | Status |
| --- | --- |
| Title | Unique title on every public route (home, shop, product, about, contact, FAQ, all policy pages) |
| Meta description | Present on every public route |
| Canonical URL | `rel="canonical"` on each leaf route via `absoluteUrl()`, self-referencing |
| robots.txt | Exists, allows all, has a `Sitemap:` line |
| sitemap.xml | Server route at `/sitemap.xml`, static pages + all product pages |
| Open Graph | og:title / og:description / og:url everywhere; og:type + og:site_name at root; og:image on home, about, product |
| Twitter/X | `twitter:card = summary_large_image` at root; `twitter:image` on home and product |
| JSON-LD | Organization + WebSite (root), Product (product pages), FAQPage (FAQ), BreadcrumbList (product pages) |
| Clean URLs | `/shop`, `/about`, `/products/<slug>` — no hashes or query-driven pages |
| Headings | One `h1` per page |
| Alt text | Decorative images use `alt=""`; content images (product, hero, founder) have descriptive alt |
| Fast loading | `vite-imagetools` WebP conversion, lazy loading, optimized logo |
| Mobile responsive | Tailwind responsive layout throughout |

## What's missing / broken

1. **Canonical + og:url point at `localhost:8080` in production.**
   `src/lib/site-url.ts` falls back to `http://localhost:8080` and `.env` sets
   `VITE_APP_URL="http://localhost:8080"`. Every canonical, og:url and sitemap
   `<loc>` will be a localhost URL unless the deploy env sets `VITE_APP_URL`.
   This is the single most damaging item — Google would drop the whole site.

2. **robots.txt has a relative `Sitemap: /sitemap.xml`.** The sitemap directive
   must be an absolute URL or crawlers ignore it.

3. **`/cart` is both `noindex` and listed in sitemap.xml.** Conflicting signal;
   remove it from the sitemap.

4. **No Product schema on the shop listing page.** An `ItemList` of products on
   `/shop` helps Google understand the catalogue.

5. **No BreadcrumbList outside product pages.** `/shop`, `/about`, `/faq`,
   `/contact` and the policy pages have none.

6. **No `og:image` / `twitter:image` on shop, FAQ, contact and policy pages,**
   and no `twitter:title` / `twitter:description` anywhere (Twitter falls back
   to OG, so this is optional polish).

7. **`<lastmod>` absent from sitemap** — fine to leave out (no authoritative
   per-page timestamp exists), noted so it isn't flagged later.

## Implementation plan (domain-independent — do now)

1. **sitemap.xml** — drop the `/cart` entry (it is `noindex`), so the sitemap and
   robots signals agree.
2. **`/shop`** — add JSON-LD `ItemList` of all products (name, url, image, price)
   plus a `BreadcrumbList` (Home → Shop).
3. **Breadcrumbs everywhere else** — add a small `buildBreadcrumbs()` helper in a new
   `src/lib/seo.ts` and wire it into `/about`, `/faq`, `/contact`, `/shipping`,
   `/refund`, `/privacy`, `/terms`.
4. **Social image fallback** — add `og:image` + `twitter:image` (hero image) to shop,
   FAQ, contact and the policy pages so shared links never render blank.
5. Verify: build, then curl `/sitemap.xml` and inspect a couple of rendered heads.

All of these use the existing `absoluteUrl()` helper, so they pick up the real domain
automatically once it's set.

## Deferred until you give the domain

- `src/lib/site-url.ts` fallback still points at `http://localhost:8080`; swap it for
  the real domain (or set `VITE_APP_URL` in the deploy env) so canonical, og:url and
  sitemap `<loc>` are correct in production.
- `public/robots.txt` `Sitemap:` line needs to become an absolute URL on that domain.

