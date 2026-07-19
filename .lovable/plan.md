## Goal
Stop repeating "whole-body wellness" everywhere. Vary the phrasing with natural body-health keywords (digestion, energy, skin, immunity, sleep, mood, gut, everyday health, feel-good rituals, clean nutrition, etc.) so the copy reads human, not templated.

## Where "whole-body wellness" currently repeats & what to swap to

### `src/routes/__root.tsx` (global SEO)
- Title: keep "Wellkynd — Clean Supplements, Probiotics & Everyday Wellness" (drop "whole-body wellness").
- Description: "Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — from a certified coach in India."
- Keywords: mix — `probiotics, digestive bitters, magnesium bisglycinate, immunity blend, bloating relief, skin health, energy support, clean supplements India`.
- JSON-LD org description: same natural mix.

### `src/routes/index.tsx`
- Home meta title: "Wellkynd — Clean Supplements, Probiotics & Everyday Wellness"
- Home meta description: rewrite to "probiotics, digestive teas, magnesium, skin and immunity blends" (already close — remove the second "whole-body wellness").
- Hero body copy (line 84): "A curated store for digestion, energy, skin and everyday feel-good." (currently "A curated store for your whole body." — fine to keep, but vary if it repeats nearby.)
- Pillar #3 body (line 145): "Our formulas support digestion, mood and energy together — helping the cause, not just the symptom."
- Testimonials H2 (line 158): "Real feel-good journeys." (instead of "Real whole-body wellness journeys.")
- Newsletter H2 (line 190): "Feel-good tips to your inbox."
- Newsletter subcopy (line 193): "Weekly tips for digestion, energy and skin, seasonal routines, and first looks at new drops."
- Newsletter success toast (line 230): "You're in! We'll send feel-good tips and first looks at new drops."
- Success popup body: same tone — "digestion, skin and energy tips".

### `src/components/site-footer.tsx`
- Tagline (line 23): "Clean, lab-tested supplements and teas for digestion, energy, skin and immunity — so you feel good in your body again."

### `src/components/chat-widget.tsx`
- Intro (line 83): "Hi, I'm Kynd 🌿 — your everyday wellness coach. Ask me about food habits, routines, or product picks for digestion, skin, energy and sleep."
- Subtitle (line 171): "Everyday wellness coach"

### `src/routes/api/chat.ts`
- System prompt persona: "Kynd, an everyday wellness coach who helps with digestion, skin, energy, sleep and clean nutrition."

### `src/routes/shop.tsx`
- Title: "Shop Clean Supplements, Probiotics & Digestive Teas — Wellkynd"
- Description: keep the SEO keyword mix (probiotics, digestive teas, magnesium, immunity, skin) — drop the "whole-body wellness" phrase.

### `src/routes/faq.tsx`
- Keep "Wellness FAQ" (already varied).

## Left as-is
- Category label `Gut Health` and product/knowledge-base copy — intentional.
- Any single remaining "whole-body wellness" mention is fine; the goal is variety, not banning the phrase.

## Verification
- `rg -n "whole-body wellness" src/` returns at most 1 occurrence.
- Skim home, footer, chat widget, shop head, and root head — each uses a different natural phrasing.
