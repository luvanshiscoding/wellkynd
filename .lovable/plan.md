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

## Implementation plan

1. **Fix the site URL** — change the fallback in `src/lib/site-url.ts` from
   `http://localhost:8080` to the production domain, so canonical/og/sitemap are
   correct even when `VITE_APP_URL` is unset. Keep the env override for local dev.
2. **robots.txt** — make the `Sitemap:` line absolute against the production domain.
3. **sitemap.xml** — drop the `/cart` entry (it is noindex).
4. **`/shop`** — add JSON-LD `ItemList` of products (name, url, image, price) plus a
   `BreadcrumbList` (Home → Shop), and an `og:image`/`twitter:image` using the hero image.
5. **Breadcrumbs on remaining pages** — add a small shared helper in `src/lib/site-url.ts`
   (or a new `src/lib/seo.ts`) that builds a BreadcrumbList, and wire it into
   `/about`, `/faq`, `/contact`, `/shipping`, `/refund`, `/privacy`, `/terms`.
6. **Social image fallback** — add `og:image` + `twitter:image` (hero image) to the
   pages currently missing one, so shared links never render blank.
7. Verify: build, then curl `/sitemap.xml` and check a couple of rendered heads.

## Note

Which production domain should I bake in — `wellkynd.com` (the domain discussed
earlier) or the current Lovable URL? I'll use the Lovable project URL unless you
say otherwise.
