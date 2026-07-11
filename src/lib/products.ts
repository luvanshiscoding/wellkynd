import biome from "@/assets/product-biome.jpg?format=webp&quality=78&w=900";
import bitters from "@/assets/product-bitters.jpg?format=webp&quality=78&w=900";
import clay from "@/assets/product-clay.jpg?format=webp&quality=78&w=900";
import magnesium from "@/assets/product-magnesium.jpg?format=webp&quality=78&w=900";
import tea from "@/assets/product-tea.jpg?format=webp&quality=78&w=900";
import immunity from "@/assets/product-immunity.jpg?format=webp&quality=78&w=900";

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  category: "Gut Health" | "Immunity" | "Energy" | "Detox" | "Sleep";
  goals: string[];
  price: number; // INR
  image: string;
  bestSeller?: boolean;
  featured?: boolean;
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
      "Helps rebuild healthy gut bacteria",
      "Eases bloating within about 3 weeks",
      "Supports comfortable, regular digestion",
    ],
    ingredients: [
      "12 well-studied probiotic strains",
      "Organic acacia fibre (a gentle prebiotic)",
      "Plant-based capsule",
    ],
    usage: "Take 1 capsule daily with your first meal.",
    description:
      "A daily formula built for the modern Indian gut. The plant-based capsule protects the strains through the stomach so they reach where they actually work.",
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
      "Gently wakes up your digestion before meals",
      "Eases heaviness after eating",
      "Supports the liver in a gentle way",
    ],
    ingredients: [
      "Organic artichoke leaf",
      "Dandelion root",
      "Gentian, fennel, ginger",
      "Cane alcohol base (non-GMO)",
    ],
    usage: "10–15 drops in water, 15 minutes before meals.",
    description:
      "A traditional herbal drop that gets your stomach ready before you eat. Bitter to taste, calming for the belly.",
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
      "Gently helps clear everyday build-up",
      "Supports clearer skin",
      "Helps things move regularly",
    ],
    ingredients: [
      "Food-grade cleansing clay",
      "Organic psyllium husk (natural fibre)",
      "Activated charcoal",
    ],
    usage: "1 tsp in water, once daily, away from meals.",
    description:
      "A gentle daily reset for days you feel weighed down. Made from carefully sourced, lab-tested clay with no fillers.",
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
      "Helps you fall into deeper sleep",
      "Calms a busy mind",
      "Eases tight, tired muscles",
    ],
    ingredients: [
      "Gentle magnesium (300mg, easy-to-absorb form)",
      "L-theanine (a calming amino acid from tea)",
      "Plant-based capsule",
    ],
    usage: "Take 2 capsules 30 minutes before bed.",
    description:
      "One of the gentlest, easiest-to-absorb forms of magnesium — chosen so it calms you without upsetting your stomach.",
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
      "Eases bloating after meals",
      "Soothes an unsettled stomach",
      "Naturally caffeine-free",
    ],
    ingredients: [
      "Peppermint, fennel, chamomile",
      "Licorice root",
      "Rose petals",
    ],
    usage: "Steep 1 tsp in hot water for 5 minutes. Enjoy after meals.",
    description:
      "A hand-blended herbal tea — the perfect calm end to a full meal.",
  },
  {
    slug: "immunity-elixir",
    name: "Immunity Blend",
    tagline: "Daily Immune Support",
    category: "Immunity",
    goals: ["Immune Resilience"],
    price: 1850,
    image: immunity,
    bestSeller: true,
    stock: 34,
    benefits: [
      "Helps you stay strong through changing seasons",
      "Supports throat and chest health",
      "Rich in natural antioxidants",
    ],
    ingredients: [
      "Elderberry extract",
      "Amla, tulsi and giloy (traditional immunity herbs)",
      "Raw wildflower honey",
    ],
    usage: "1 tsp daily, straight or in warm water.",
    description:
      "Traditional Ayurvedic immunity herbs, made in a modern way. A simple daily spoon for staying well.",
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