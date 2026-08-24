import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { z } from "zod";
import { ProductCard } from "@/components/product-card";
import { healthGoals, products, categories } from "@/lib/products";
import { useEffectiveProducts } from "@/lib/effective-products";
import { absoluteUrl } from "@/lib/site-url";
import { breadcrumbScript, socialImageMeta } from "@/lib/seo";

const shopSearchSchema = z.object({
  goal: z.string().optional(),
  category: z.string().optional(),
  q: z.string().optional(),
});

export const Route = createFileRoute("/shop")({
  validateSearch: shopSearchSchema,
  head: () => ({
    meta: [
      { title: "Shop Clean Supplements, Probiotics & Digestive Teas — Wellkynd" },
      {
        name: "description",
        content:
          "Shop the full range: probiotics, digestive teas, magnesium, skin and immunity blends — every batch lab-tested, clean, and free of fillers.",
      },
      { property: "og:title", content: "Shop Clean Supplements, Probiotics & Digestive Teas — Wellkynd" },
      {
        property: "og:description",
        content: "Probiotics, digestive teas, magnesium, skin and immunity blends — lab-tested, small-batch, made in India.",
      },
      { property: "og:url", content: absoluteUrl("/shop") },
      ...socialImageMeta(),
    ],
    links: [{ rel: "canonical", href: absoluteUrl("/shop") }],
    scripts: [
      breadcrumbScript([{ name: "Shop", path: "/shop" }]),
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Wellkynd supplements & teas",
          numberOfItems: products.length,
          itemListElement: products.map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: {
              "@type": "Product",
              name: p.name,
              url: absoluteUrl(`/products/${p.slug}`),
              image: absoluteUrl(p.image),
              category: p.category,
              brand: { "@type": "Brand", name: "Wellkynd" },
              offers: {
                "@type": "Offer",
                price: p.price,
                priceCurrency: "INR",
                availability:
                  p.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                url: absoluteUrl(`/products/${p.slug}`),
              },
            },
          })),
        }),
      },
    ],
  }),
  component: ShopPage,
});


function ShopPage() {
  const search = Route.useSearch();
  const [query, setQuery] = useState(search.q ?? "");
  const [goal, setGoal] = useState<string | undefined>(search.goal);
  const [category, setCategory] = useState<string | undefined>(search.category);
  const [sort, setSort] = useState<"featured" | "popular" | "price-asc" | "price-desc">("featured");
  const effective = useEffectiveProducts();
  const source = effective.length ? effective : products;

  const filtered = useMemo(() => {
    let list = [...source];
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.tagline.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      );
    }
    if (goal) list = list.filter((p) => p.goals.includes(goal));
    if (category) list = list.filter((p) => p.category === category);
    if (sort === "popular") list.sort((a, b) => Number(!!b.bestSeller) - Number(!!a.bestSeller));
    if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
    if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
    return list;
  }, [query, goal, category, sort, source]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-16">
      <header className="mb-12 max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          Our Products
        </p>
        <h1 className="mt-3 text-4xl font-medium tracking-tight md:text-5xl">Shop all products</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Every formula is lab-tested and free of unnecessary fillers.
        </p>
      </header>

      <div className="mb-6 grid gap-4 md:grid-cols-[1fr_auto_auto]">
        <input
          type="search"
          aria-label="Search products"
          placeholder="Search products..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="rounded-full bg-background px-5 py-3 text-sm ring-1 ring-border outline-none focus:ring-primary"
        />
        <select
          aria-label="Filter by category"
          value={category ?? ""}
          onChange={(e) => setCategory(e.target.value || undefined)}
          className="rounded-full bg-background px-4 py-3 text-sm ring-1 ring-border focus:ring-primary"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="rounded-full bg-background px-4 py-3 text-sm ring-1 ring-border focus:ring-primary"
        >
          <option value="featured">Sort: Featured</option>
          <option value="popular">Most Popular</option>
          <option value="price-asc">Price: Low to High</option>
          <option value="price-desc">Price: High to Low</option>
        </select>
      </div>

      <div className="mb-10 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setGoal(undefined)}
          className={`rounded-full px-4 py-1.5 text-xs font-medium ring-1 transition-colors ${
            !goal
              ? "bg-primary text-primary-foreground ring-primary"
              : "bg-background ring-border hover:bg-muted"
          }`}
        >
          All goals
        </button>
        {healthGoals.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGoal(g === goal ? undefined : g)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium ring-1 transition-colors ${
              g === goal
                ? "bg-primary text-primary-foreground ring-primary"
                : "bg-background ring-border hover:bg-muted"
            }`}
          >
            {g}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-24 text-center text-sm text-muted-foreground">
          No products match those filters.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-6 md:grid-cols-3 md:gap-8 lg:grid-cols-4">
          {filtered.map((p, i) => (
            <ProductCard key={p.slug} product={p} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
