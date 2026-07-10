import { products, formatINR } from "./products";

const gutHealthPrimer = [
  {
    topic: "What is the gut microbiome?",
    body: "The gut microbiome is the trillions of bacteria, fungi, and other microbes living mostly in the large intestine. A diverse, balanced microbiome supports digestion, immune function, mood, and energy. Diversity drops with ultra-processed food, chronic stress, poor sleep, antibiotics, and low fiber intake.",
  },
  {
    topic: "Bloating and post-meal discomfort",
    body: "Bloating is often caused by slow digestion, low stomach acid, food sensitivities, or dysbiosis (imbalanced gut bacteria). Helpful daily habits: eat slowly and chew thoroughly, sip warm water instead of iced drinks with meals, take a 10-minute walk after eating, and reduce late-night heavy meals. Bitters before meals prime digestive enzymes; peppermint and fennel tea calm after meals.",
  },
  {
    topic: "Probiotics vs prebiotics",
    body: "Probiotics are live beneficial bacteria (found in fermented foods and supplements). Prebiotics are fibers that feed those bacteria (found in onions, garlic, oats, bananas, acacia). A daily pre + probiotic combined with a fiber-rich diet is more effective than either alone.",
  },
  {
    topic: "The gut-immune connection",
    body: "About 70% of the immune system lives in the gut lining. A healthy gut barrier keeps pathogens out and trains immune cells to respond appropriately. Support it with fermented foods, colorful plants, quality sleep, and stress management. Elderberry, amla, tulsi, and giloy are traditional botanicals for seasonal immune resilience.",
  },
  {
    topic: "Sleep, magnesium, and the gut",
    body: "Poor sleep disrupts gut motility and microbial rhythms. Magnesium bisglycinate is the gentlest, most bioavailable form — it calms the nervous system without the loose stools that magnesium citrate can cause. Best taken 30 minutes before bed.",
  },
  {
    topic: "Detox — what it actually means",
    body: "Your liver, kidneys, and gut are your detox organs. 'Detox' supplements do not replace them — they support elimination. Bentonite clay and psyllium can gently bind everyday toxins in the digestive tract; always take them away from meals and medications, with plenty of water.",
  },
  {
    topic: "Building a daily gut ritual",
    body: "A simple, sustainable rhythm: warm water with lemon on waking, bitters before your largest meal, a probiotic with breakfast, digestive tea after dinner, magnesium before bed. Consistency matters more than intensity — most people notice changes in 3 to 4 weeks.",
  },
  {
    topic: "When to see a doctor",
    body: "Persistent bloating, unintended weight loss, blood in stool, severe abdominal pain, or symptoms that last more than 4 weeks warrant a consultation with a qualified healthcare provider. Supplements support wellness — they are not a substitute for medical care.",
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
  const guidanceDocs = gutHealthPrimer
    .map((g) => `TOPIC: ${g.topic}\n${g.body}`)
    .join("\n\n");
  return `=== PRODUCT CATALOG ===\n${productDocs}\n\n=== GUT HEALTH GUIDANCE ===\n${guidanceDocs}`;
}