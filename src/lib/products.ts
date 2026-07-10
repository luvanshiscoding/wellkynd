import biome from "@/assets/product-biome.jpg";
import bitters from "@/assets/product-bitters.jpg";
import clay from "@/assets/product-clay.jpg";
import magnesium from "@/assets/product-magnesium.jpg";
import tea from "@/assets/product-tea.jpg";
import immunity from "@/assets/product-immunity.jpg";

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  category: "Gut Health" | "Immunity" | "Energy" | "Detox" | "Sleep";
  goals: string[];
  price: number; // INR
  image: string;
  bestSeller?: boolean;
  stock: number;
  benefits: string[];
  ingredients: string[];
  usage: string;
  description: string;
};

export const products: Product[] = [
  {
    slug: "advanced-biome-support",
    name: "Advanced Biome Support",
    tagline: "Daily Pre + Probiotic",
    category: "Gut Health",
    goals: ["Bloating & Digestion", "Immune Resilience"],
    price: 2499,
    image: biome,
    bestSeller: true,
    stock: 42,
    benefits: [
      "Restores healthy gut flora",
      "Reduces bloating within 3 weeks",
      "Supports regularity and comfort",
    ],
    ingredients: [
      "12 clinically studied probiotic strains (25B CFU)",
      "Organic acacia prebiotic fiber",
      "Vegetable cellulose capsule",
    ],
    usage: "Take 1 capsule daily with your first meal.",
    description:
      "A foundational daily formula built on strains researched for the modern Indian gut. Encapsulated in acid-resistant vegetable capsules so they arrive where they work.",
  },
  {
    slug: "digestive-bitters",
    name: "Digestive Bitters",
    tagline: "Artichoke & Dandelion Root",
    category: "Gut Health",
    goals: ["Bloating & Digestion"],
    price: 1250,
    image: bitters,
    bestSeller: true,
    stock: 28,
    benefits: [
      "Stimulates natural digestive enzymes",
      "Eases post-meal heaviness",
      "Supports gentle liver function",
    ],
    ingredients: [
      "Organic artichoke leaf",
      "Dandelion root",
      "Gentian, fennel, ginger",
      "Non-GMO cane alcohol base",
    ],
    usage: "10–15 drops in water, 15 minutes before meals.",
    description:
      "A time-tested botanical tincture that primes your digestive system before every meal. Bitter by design, calming by result.",
  },
  {
    slug: "vital-cleanse-clay",
    name: "Vital Cleanse Clay",
    tagline: "Detoxifying Bentonite Complex",
    category: "Detox",
    goals: ["Bloating & Digestion", "Skin Radiance"],
    price: 1899,
    image: clay,
    stock: 16,
    benefits: [
      "Gently binds everyday toxins",
      "Supports clearer skin",
      "Encourages regular elimination",
    ],
    ingredients: [
      "Food-grade calcium bentonite clay",
      "Organic psyllium husk",
      "Activated charcoal",
    ],
    usage: "1 tsp in water, once daily, away from meals.",
    description:
      "A grounding cleanse formula for the days that need a reset. Made from carefully sourced, lab-tested clay with no fillers.",
  },
  {
    slug: "nightly-bloom-magnesium",
    name: "Nightly Bloom Magnesium",
    tagline: "Chelated Magnesium Bisglycinate",
    category: "Sleep",
    goals: ["Mental Clarity", "Sustained Energy"],
    price: 1550,
    image: magnesium,
    bestSeller: true,
    stock: 63,
    benefits: [
      "Supports restorative sleep",
      "Calms the nervous system",
      "Eases muscle tension",
    ],
    ingredients: [
      "Magnesium bisglycinate 300mg",
      "L-theanine",
      "Vegetable capsule",
    ],
    usage: "Take 2 capsules 30 minutes before bed.",
    description:
      "The gentlest, most bioavailable form of magnesium — chosen so it soothes without upsetting digestion.",
  },
  {
    slug: "soothe-flow-tea",
    name: "Soothe & Flow Tea",
    tagline: "Loose Leaf Digestive Blend",
    category: "Gut Health",
    goals: ["Bloating & Digestion", "Sustained Energy"],
    price: 950,
    image: tea,
    stock: 88,
    benefits: [
      "Calms after-meal bloating",
      "Soothes the digestive lining",
      "Naturally caffeine-free",
    ],
    ingredients: [
      "Peppermint, fennel, chamomile",
      "Licorice root",
      "Rose petals",
    ],
    usage: "Steep 1 tsp in hot water for 5 minutes. Enjoy after meals.",
    description:
      "A hand-blended botanical infusion designed as the perfect end to a full meal.",
  },
  {
    slug: "immunity-elixir",
    name: "Immunity Elixir",
    tagline: "Daily Immune Tonic",
    category: "Immunity",
    goals: ["Immune Resilience"],
    price: 1850,
    image: immunity,
    bestSeller: true,
    stock: 34,
    benefits: [
      "Strengthens seasonal defenses",
      "Supports upper-respiratory health",
      "Rich in antioxidants",
    ],
    ingredients: [
      "Elderberry extract",
      "Amla, tulsi, giloy",
      "Raw wildflower honey",
    ],
    usage: "1 tsp daily, straight or in warm water.",
    description:
      "Ancient Ayurvedic immunity herbs meet modern extraction. A daily ritual for resilience.",
  },
];

export const categories = [
  { slug: "gut-health", name: "Gut Health" as const },
  { slug: "immunity", name: "Immunity" as const },
  { slug: "energy", name: "Energy" as const },
  { slug: "detox", name: "Detox" as const },
  { slug: "sleep", name: "Sleep" as const },
];

export const healthGoals = [
  "Bloating & Digestion",
  "Sustained Energy",
  "Immune Resilience",
  "Mental Clarity",
  "Skin Radiance",
];

export function getProduct(slug: string) {
  return products.find((p) => p.slug === slug);
}

export function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
}