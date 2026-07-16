import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { useWishlist } from "@/lib/wishlist";
import { useEffectiveProducts } from "@/lib/effective-products";
import { products } from "@/lib/products";

export const Route = createFileRoute("/wishlist")({
  head: () => ({
    meta: [
      { title: "Your Wishlist — GutGood" },
      { name: "description", content: "Saved products you love, all in one place." },
    ],
  }),
  component: WishlistPage,
});

function WishlistPage() {
  const { items } = useWishlist();
  const effective = useEffectiveProducts();
  const source = effective.length ? effective : products;
  const saved = source.filter((p) => items.includes(p.slug));

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <div className="mb-8 flex items-end justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Your saved list
          </p>
          <h1 className="mt-2 text-2xl font-medium tracking-tight md:text-3xl">
            Wishlist ({saved.length})
          </h1>
        </div>
        <Link
          to="/shop"
          className="border-b border-border pb-0.5 text-xs font-medium hover:border-primary hover:text-primary"
        >
          Continue shopping
        </Link>
      </div>

      {saved.length === 0 ? (
        <div className="rounded-2xl border border-border/60 bg-card px-6 py-16 text-center">
          <Heart className="mx-auto mb-4 size-8 text-muted-foreground" aria-hidden />
          <h2 className="text-lg font-medium">Nothing saved yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Tap the heart on any product to save it here for later.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)]"
          >
            Browse the shop
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
          {saved.map((p, i) => (
            <ProductCard key={p.slug} product={p} index={i} />
          ))}
        </div>
      )}
    </section>
  );
}