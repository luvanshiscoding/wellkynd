import { createFileRoute, notFound, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";
import { formatINR, getProduct, products, type Product } from "@/lib/products";
import { ProductCard } from "@/components/product-card";
import { markCartForAuthMerge, useCart } from "@/lib/cart";
import { supabase } from "@/integrations/supabase/client";
import { useEffectiveProduct, useEffectiveProducts } from "@/lib/effective-products";
import { absoluteUrl } from "@/lib/site-url";
import { getProductImageSources } from "@/lib/product-images";
import { useMarketing } from "@/lib/marketing";
import { WishlistButton } from "@/components/wishlist-button";
import { ProductReviews } from "@/components/product-reviews";
import { setPostAuthTarget } from "@/lib/post-auth";

export const Route = createFileRoute("/products/$slug")({
  loader: ({ params }) => {
    const product = getProduct(params.slug);
    if (!product) throw notFound();
    return { product } as { product: Product };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Product not found — Wellkynd" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const { product } = loaderData;
    const url = absoluteUrl(`/products/${params.slug}`);
    const image = typeof product.image === "string" && product.image.startsWith("http")
      ? product.image
      : absoluteUrl(product.image);
    return {
      meta: [
        { title: `${product.name} — ${product.tagline} | Wellkynd` },
        { name: "description", content: product.description },
        { property: "og:title", content: `${product.name} — Wellkynd` },
        { property: "og:description", content: product.description },
        { property: "og:image", content: image },
        { property: "og:type", content: "product" },
        { property: "og:url", content: url },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: product.name,
            image,
            description: product.description,
            category: product.category,
            brand: { "@type": "Brand", name: "Wellkynd" },
            offers: {
              "@type": "Offer",
              price: product.price,
              priceCurrency: "INR",
              availability:
                product.stock > 0
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
            url,
            },
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
              { "@type": "ListItem", position: 2, name: "Shop", item: absoluteUrl("/shop") },
              { "@type": "ListItem", position: 3, name: product.name, item: url },
            ],
          }),
        },
      ],
    };
  },
  component: ProductPage,
  notFoundComponent: ProductNotFound,
});

function ProductPage() {
  const { product: base } = Route.useLoaderData() as { product: Product };
  const effective = useEffectiveProduct(base.slug, base);
  const product = effective ?? base;
  const unavailable = !effective;
  const [qty, setQty] = useState(1);
  const { add } = useCart();
  const navigate = useNavigate();
  const [added, setAdded] = useState(false);
  const allEffective = useEffectiveProducts();
  const related = (allEffective.length ? allEffective : products)
    .filter((p) => p.slug !== product.slug)
    .slice(0, 4);
  const heroSources = getProductImageSources(product.slug);
  const { guard, track } = useMarketing();

  return (
    <div className="mx-auto max-w-7xl px-6 py-12">
      <nav className="mb-8 text-xs uppercase tracking-widest text-muted-foreground">
        <Link to="/shop" className="hover:text-primary">
          Shop
        </Link>
        <span className="mx-2">/</span>
        <span>{product.category}</span>
      </nav>

      <div className="grid gap-12 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-3xl bg-card ring-1 ring-border/60">
          <WishlistButton slug={product.slug} className="absolute right-4 top-4 z-10 shadow-sm" />
          <picture>
            {heroSources ? (
              <source
                type="image/avif"
                srcSet={heroSources.avif}
                sizes="(min-width: 768px) 50vw, 100vw"
              />
            ) : null}
            {heroSources ? (
              <source
                type="image/webp"
                srcSet={heroSources.webp}
                sizes="(min-width: 768px) 50vw, 100vw"
              />
            ) : null}
            <img
              src={product.image}
              alt={product.name}
              width={900}
              height={1100}
              fetchPriority="high"
              decoding="async"
              className="aspect-[4/5] w-full bg-muted object-cover"
            />
          </picture>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            {product.category}
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-tight md:text-4xl">{product.name}</h1>
          <p className="mt-2 text-lg text-muted-foreground">{product.tagline}</p>
          <p className="mt-6 text-2xl font-semibold">{formatINR(product.price)}</p>
          <p className="mt-6 max-w-prose text-base text-foreground/85">{product.description}</p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center rounded-full bg-background ring-1 ring-border">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="grid size-10 place-items-center rounded-full hover:bg-muted"
                aria-label="Decrease quantity"
              >
                <Minus className="size-4" />
              </button>
              <span className="w-8 text-center text-sm font-medium">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(product.stock, q + 1))}
                className="grid size-10 place-items-center rounded-full hover:bg-muted"
                aria-label="Increase quantity"
              >
                <Plus className="size-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                if (unavailable || product.stock <= 0) return;
                guard(() => {
                  add(product.slug, qty);
                  track("add_to_cart", product.slug, qty);
                  setAdded(true);
                  setTimeout(() => setAdded(false), 1600);
                });
              }}
              disabled={unavailable || product.stock <= 0}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-50"
            >
              {added ? (
                <>
                  <Check className="size-4" /> Added
                </>
              ) : (
                <>
                  <ShoppingBag className="size-4" />
                  {unavailable ? "Unavailable" : product.stock <= 0 ? "Sold out" : "Add to Cart"}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (unavailable || product.stock <= 0) return;
                add(product.slug, qty);
                track("add_to_cart", product.slug, qty);
                const { data } = await supabase.auth.getSession();
                if (data.session) {
                  void navigate({ to: "/checkout" });
                } else {
                  // Remember the buy-now destination so sign-in (including the
                  // Google popup flow) lands straight on checkout.
                  markCartForAuthMerge();
                  setPostAuthTarget("/checkout");
                  try {
                    sessionStorage.setItem("pt.auth.next", "/checkout");
                  } catch {}
                  void navigate({ to: "/auth", search: { next: "/checkout" } });
                }
              }}
              disabled={unavailable || product.stock <= 0}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-foreground ring-1 ring-border transition-colors hover:bg-muted disabled:opacity-50"
            >
              Buy Now
            </button>
          </div>
          {unavailable ? (
            <p className="mt-3 text-xs text-destructive">Currently unavailable.</p>
          ) : product.stock <= 0 ? (
            <p className="mt-3 text-xs text-destructive">Sold out — check back soon.</p>
          ) : product.stock <= 10 ? (
            <p className="mt-3 rounded-full bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive inline-block">
              🔥 Hurry! Only {product.stock} left in stock
            </p>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              In stock — ships within 2 business days
            </p>
          )}

          <div className="mt-10 grid gap-8">
            <Section title="Benefits">
              <ul className="space-y-2">
                {product.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-sm text-foreground/85">
                    <Check className="mt-0.5 size-4 text-primary" /> {b}
                  </li>
                ))}
              </ul>
            </Section>
            <Section title="Ingredients">
              <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/85">
                {product.ingredients.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </Section>
            <Section title="How to use">
              <p className="text-sm text-foreground/85">{product.usage}</p>
            </Section>
          </div>
        </div>
      </div>

      <ProductReviews slug={product.slug} />

      <section className="mt-24">
        <h2 className="mb-8 text-2xl font-medium tracking-tight">You may also love</h2>
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4 md:gap-8">
          {related.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">{title}</p>
      {children}
    </div>
  );
}

function ProductNotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-32 text-center">
      <h1 className="text-2xl font-medium">Product not found</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        The product you're looking for doesn't exist or is no longer available.
      </p>
      <Link
        to="/shop"
        className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
      >
        Back to shop
      </Link>
    </div>
  );
}
