import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { products as staticProducts, type Product } from "./products";

export type ProductOverride = {
  slug: string;
  name: string | null;
  tagline: string | null;
  description: string | null;
  category: string | null;
  image_url: string | null;
  benefits: string[] | null;
  ingredients: string[] | null;
  usage: string | null;
  price_inr: number | null;
  stock: number | null;
  active: boolean;
  deleted: boolean;
  featured?: boolean;
  best_seller?: boolean | null;
};

function mergeOne(base: Product | null, o: ProductOverride | undefined): Product | null {
  if (o?.deleted) return null;
  if (!base) {
    // New product created by admin (no static entry). Requires name/price/image.
    if (!o || !o.name || o.price_inr == null || !o.image_url) return null;
    return {
      slug: o.slug,
      name: o.name,
      tagline: o.tagline ?? "",
      category: (o.category ?? "Gut Health") as Product["category"],
      goals: [],
      price: o.price_inr,
      image: o.image_url,
      stock: o.stock ?? 0,
      benefits: o.benefits ?? [],
      ingredients: o.ingredients ?? [],
      usage: o.usage ?? "",
      description: o.description ?? "",
      bestSeller: o.best_seller ?? false,
      featured: o.featured ?? false,
    };
  }
  if (!o) return base;
  if (o.active === false) return null;
  return {
    ...base,
    name: o.name ?? base.name,
    tagline: o.tagline ?? base.tagline,
    description: o.description ?? base.description,
    category: (o.category as Product["category"]) ?? base.category,
    image: o.image_url ?? base.image,
    price: o.price_inr ?? base.price,
    stock: o.stock ?? base.stock,
    benefits: o.benefits && o.benefits.length ? o.benefits : base.benefits,
    ingredients: o.ingredients && o.ingredients.length ? o.ingredients : base.ingredients,
    usage: o.usage ?? base.usage,
    bestSeller: o.best_seller ?? base.bestSeller,
    featured: o.featured ?? base.featured,
  };
}

export function mergeProducts(overrides: ProductOverride[]): Product[] {
  const oMap = new Map<string, ProductOverride>();
  for (const o of overrides) oMap.set(o.slug, o);
  const seen = new Set<string>();
  const merged: Product[] = [];
  for (const base of staticProducts) {
    seen.add(base.slug);
    const m = mergeOne(base, oMap.get(base.slug));
    if (m) merged.push(m);
  }
  for (const o of overrides) {
    if (seen.has(o.slug)) continue;
    const m = mergeOne(null, o);
    if (m) merged.push(m);
  }
  return merged;
}

async function fetchOverrides(): Promise<ProductOverride[]> {
  const { data, error } = await supabase.from("product_overrides").select("*");
  if (error) return [];
  return (data ?? []) as unknown as ProductOverride[];
}

export function useEffectiveProducts() {
  const { data } = useQuery({
    queryKey: ["product-overrides"],
    queryFn: fetchOverrides,
    staleTime: 30_000,
  });
  const overrides = data ?? [];
  return mergeProducts(overrides);
}

export function useEffectiveProduct(slug: string, fallback: Product | null) {
  const { data } = useQuery({
    queryKey: ["product-overrides"],
    queryFn: fetchOverrides,
    staleTime: 30_000,
  });
  const overrides = data ?? [];
  const o = overrides.find((x) => x.slug === slug);
  return mergeOne(fallback, o);
}