## Decisions (chosen for you)
- **New brand name:** **Wellkynd** — modern, whole-body wellness feel; **wellkynd.com** confirmed available at standard registrar price (well under $15/yr).
- **Copy framing:** "Whole-body wellness" (per your answer).
- **Category label** `Gut Health` in `src/lib/products.ts` is preserved (it's a real product category).

## Brand rename: GutGood → Wellkynd
Global replace across all user-facing strings and metadata:
- `src/routes/__root.tsx` — page title, description, meta keywords, og:*, twitter:*, JSON-LD `name`, author.
- `src/routes/index.tsx` — head block, hero copy, success modal ("Welcome to GutGood" → "Welcome to Wellkynd").
- `src/routes/{auth,cart,shop,terms,privacy,refund,shipping,faq}.tsx` — all `GutGood` occurrences in titles/descriptions/og/text.
- `src/components/site-header.tsx` — logo text + aria-label.
- `src/components/site-footer.tsx` — brand name + copyright line.
- `src/components/chat-widget.tsx` — assistant intro & role subtitle.
- `README.md`, `LICENSE`, `.env.example` header, `package.json` `name` field (if `gutgood`).

## Replace bare "gut" copy with whole-body wellness framing
### `src/routes/index.tsx`
1. Line 77 eyebrow: `Fitness · Skin · Makeup · Gut · Everyday Wellness` → `Fitness · Skin · Beauty · Gut Health · Everyday Wellness`
2. Line 81 rotating words: `["fitness","skin","beauty","gut","energy"]` → `["fitness","glowing skin","clean beauty","gut health","daily energy"]`
3. Line 145 body: `Our formulas support the gut, mind and mood together …` → `Our formulas support your body, mind and mood together …`
4. **Line 157 (selected):** `Real gut health journeys.` → `Real whole-body wellness journeys.`
5. **Line 189 (selected):** `Gut-friendly tips to your inbox.` → `Whole-body wellness tips to your inbox.`
6. Line 193: `Weekly tips for a happy gut, seasonal routines…` → `Weekly tips for whole-body wellness, seasonal routines…`
7. Line 230 toast: `We'll send gut-friendly tips…` → `We'll send whole-body wellness tips…`
8. Line 420 testimonial: `…My gut feels calmer.` → `…My digestion feels calmer and I feel lighter overall.`
9. Line 432 testimonial: `The gut-calm tea has become my nightly routine…` → `The bedtime calm tea has become my nightly routine…`

### `src/components/site-footer.tsx`
10. **Line 23 (selected):** `Clean, lab-tested gut health supplements and simple coaching — so you feel good in your body again.` → `Clean, lab-tested whole-body wellness essentials and simple coaching — so you feel good in your body again.`

### `src/components/chat-widget.tsx`
11. Line 83 intro: `Hi, I'm Bloom 🌿 — your fitness and gut-health coach…` → `Hi, I'm Kynd 🌿 — your whole-body wellness coach. Ask me about food habits, healthy routines, or product picks for digestion, skin, energy, and sleep.`
12. Line 171 subtitle: `Fitness & gut coach` → `Whole-body wellness coach`

### `src/routes/shop.tsx`
13. Title: `Shop Gut Health Supplements, Probiotics & Teas — GutGood` → `Shop Whole-Body Wellness Essentials — Wellkynd`
14. Description: adjust to whole-body wellness framing while keeping "probiotics, digestive teas, magnesium, immunity blends" for SEO.

### `src/routes/__root.tsx` + `src/routes/index.tsx` head
15. Titles/descriptions rewritten to "Wellkynd — Whole-Body Wellness Essentials, Probiotics & Clean Supplements" with matching og/twitter.
16. Update meta keywords: keep "probiotics, digestive bitters, magnesium bisglycinate, immunity blend, bloating relief" but add "whole-body wellness, clean supplements India, natural wellness".
17. JSON-LD Organization/name → `Wellkynd`.

### `src/routes/faq.tsx`
18. Title/H1 references to "Gut Health FAQ" → "Wellness FAQ" (keep individual Q&As that legitimately mention gut/digestion — those are content, not headings).

## Left untouched (intentional)
- Category label `Gut Health` in `src/lib/products.ts` and shop filters.
- Product copy, ingredient lists, and knowledge base primer in `src/lib/knowledge-base.ts` (AI grounding needs the terminology).
- FAQ answer text that legitimately references gut/digestion.

## Domain — next step for you
After I ship the rebrand, register **wellkynd.com** at Cloudflare Registrar / Porkbun / Namecheap (~$10–13/yr). Then in Project Settings → Domains, connect it (Lovable will auto-issue SSL). Update your Supabase Auth **Site URL** and Google OAuth **Authorized redirect** to the new domain when you're ready to switch from the preview URL.

## Verification
- `rg -ni "gutgood" src/` returns 0 results.
- `rg -n "\bgut\b" src/` — only intentional matches remain (category label, FAQ answers, knowledge base).
- Visual check: home hero, testimonials, footer, chat widget, shop, and FAQ in preview.