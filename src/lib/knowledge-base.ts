import { products, formatINR } from "./products";

const wellnessPrimer = [
  {
    topic: "Everyday energy and the afternoon slump",
    body: "Steady energy comes from stable blood sugar, hydration, iron/B12 status, and sleep quality — not caffeine. Practical levers: protein + fiber at breakfast, water first thing on waking, a 5-minute walk after lunch, and cutting caffeine after 2pm. Magnesium and B-complex support mitochondrial energy; ashwagandha helps if stress is the root cause.",
  },
  {
    topic: "Skin from the inside",
    body: "Clear, calm skin depends on hydration, sleep, blood sugar balance, and antioxidant intake. Collagen peptides support skin elasticity and hair strength; vitamin C boosts natural collagen synthesis. Zinc helps with breakouts. Reduce ultra-processed food and dairy if breakouts cluster around the jawline. A gentle link with digestion exists — chronic bloating can show up on skin — but skin health is not only about digestion.",
  },
  {
    topic: "Sleep quality and magnesium",
    body: "Deep sleep is when the body repairs skin, muscle, and immune function. Magnesium bisglycinate is the gentlest, most bioavailable form — it calms the nervous system without loose stools. Best taken 30 minutes before bed. Also: dim lights an hour before sleep, avoid screens in bed, and keep the room cool.",
  },
  {
    topic: "Immunity and seasonal resilience",
    body: "A resilient immune system depends on sleep, vitamin D, zinc, and a diverse diet. Traditional herbs like elderberry, amla, tulsi, and giloy support seasonal immune response. Around 70% of immune cells sit near the gut lining, so digestion plays a supporting role — but immunity is broader than digestion alone.",
  },
  {
    topic: "Stress, mood, and adaptogens",
    body: "Chronic stress raises cortisol, disrupts sleep, worsens skin, and slows digestion. Ashwagandha and rhodiola are adaptogens that help the body regulate stress response over 4–8 weeks of daily use. Short-term: box breathing (4-4-4-4), a 10-minute walk outside, and phone-free meals.",
  },
  {
    topic: "Hydration and electrolytes",
    body: "Most people underdrink water and overdrink caffeine. Aim for 2–3 litres daily, more in Indian summers. Plain water is enough for most; add a pinch of salt and lemon after heavy sweating or workouts. Coconut water is a natural electrolyte source.",
  },
  {
    topic: "Bloating and post-meal discomfort",
    body: "Bloating is often caused by slow digestion, low stomach acid, food sensitivities, or an imbalanced microbiome. Helpful daily habits: eat slowly and chew thoroughly, sip warm water instead of iced drinks with meals, take a 10-minute walk after eating, and reduce late-night heavy meals. Bitters before meals prime digestive enzymes; peppermint and fennel tea calm after meals.",
  },
  {
    topic: "Probiotics, prebiotics, and the microbiome",
    body: "Probiotics are live beneficial bacteria (fermented foods, supplements). Prebiotics are fibers that feed them (onions, garlic, oats, bananas, acacia). A daily pre + probiotic with a fiber-rich diet is more effective than either alone. The microbiome influences digestion, immunity, and mood — a diverse diet matters more than any single supplement.",
  },
  {
    topic: "Detox — what it actually means",
    body: "Your liver, kidneys, and digestive tract are your detox organs. 'Detox' supplements do not replace them — they support elimination. Bentonite clay and psyllium can gently bind everyday toxins in the digestive tract; always take them away from meals and medications, with plenty of water.",
  },
  {
    topic: "Building a simple daily routine",
    body: "Sustainable rhythm beats intensity: warm water with lemon on waking, protein-forward breakfast, movement break mid-day, a probiotic or bitters with your largest meal, digestive or calming tea after dinner, magnesium before bed. Most people notice changes in 3 to 4 weeks.",
  },
  {
    topic: "When to see a doctor",
    body: "Persistent symptoms (>4 weeks), unintended weight loss, blood in stool, severe abdominal pain, sudden hair loss, or dramatic skin changes warrant a consultation with a qualified healthcare provider. Supplements support health — they are not a substitute for medical care.",
  },
];

function productChunk(p: (typeof products)[number]) {
  return `PRODUCT: ${p.name} (${p.tagline})
Category: ${p.category} | Goals: ${p.goals.join(", ")} | Price: ${formatINR(p.price)}
Description: ${p.description}
Benefits: ${p.benefits.join("; ")}
Ingredients: ${p.ingredients.join("; ")}
Usage: ${p.usage}
Link: /products/${p.slug}`;
}

export function buildKnowledgeContext() {
  const productDocs = products.map(productChunk).join("\n\n");
  const guidanceDocs = wellnessPrimer
    .map((g) => `TOPIC: ${g.topic}\n${g.body}`)
    .join("\n\n");
  return `=== PRODUCT CATALOG ===\n${productDocs}\n\n=== WELLNESS GUIDANCE ===\n${guidanceDocs}`;
}