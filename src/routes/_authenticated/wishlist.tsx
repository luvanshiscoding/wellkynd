import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { listWishlist, removeFromWishlist } from "@/lib/wishlist.functions";
import { useEffectiveProducts } from "@/lib/effective-products";
import { products as staticProducts, formatINR } from "@/lib/products";
import { getProductImageSources } from "@/lib/product-images";
import { useCart } from "@/lib/cart";

export const Route = createFileRoute("/_authenticated/wishlist")({
  head: () => ({
    meta: [
      { title: "Your wishlist — Wellkynd" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WishlistPage,
});

function WishlistPage() {
  const queryClient = useQueryClient();
  const { add } = useCart();
  const catalogue = useEffectiveProducts();
  const all = catalogue.length ? catalogue : staticProducts;

  const { data, isLoading } = useQuery({
    queryKey: ["wishlist"],
    queryFn: async () => (await listWishlist()).items.map((i) => i.product_slug),
    staleTime: 30_000,
  });

  const remove = useMutation({
    mutationFn: (slug: string) => removeFromWishlist({ data: { productSlug: slug } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["wishlist"] }),
  });

  const items = (data ?? [])
    .map((slug) => all.find((p) => p.slug === slug))
    .filter((p): p is (typeof all)[number] => Boolean(p));

  return (
    <div className="mx-auto max-w-5xl px-6 py-16">
      <h1 className="text-3xl font-medium tracking-tight md:text-4xl">Your wishlist</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Everything you saved for later. Move items to your cart whenever you're ready.
      </p>

      {isLoading ? (
        <p className="mt-10 text-sm text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <div className="mt-12 rounded-3xl bg-card p-10 text-center ring-1 ring-border/60">
          <Heart className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-4 text-base font-medium">Nothing saved yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Tap the heart on any product to keep it here.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Browse products
          </Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-5 sm:grid-cols-2">
          {items.map((product) => {
            const sources = getProductImageSources(product.slug);
            return (
              <li
                key={product.slug}
                className="flex gap-4 rounded-3xl bg-card p-4 ring-1 ring-border/60"
              >
                <Link to="/products/$slug" params={{ slug: product.slug }} className="shrink-0">
                  <picture>
                    {sources ? <source type="image/avif" srcSet={sources.avif} sizes="96px" /> : null}
                    {sources ? <source type="image/webp" srcSet={sources.webp} sizes="96px" /> : null}
                    <img
                      src={product.image}
                      alt={product.name}
                      width={96}
                      height={96}
                      loading="lazy"
                      decoding="async"
                      className="size-24 rounded-2xl object-cover ring-1 ring-border"
                    />
                  </picture>
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to="/products/$slug"
                    params={{ slug: product.slug }}
                    className="text-sm font-medium hover:underline"
                  >
                    {product.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">{product.tagline}</p>
                  <p className="mt-1 text-sm font-semibold">{formatINR(product.price)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        add(product.slug, 1);
                        remove.mutate(product.slug);
                      }}
                      disabled={product.stock <= 0}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      <ShoppingBag className="size-3.5" />
                      {product.stock <= 0 ? "Sold out" : "Move to cart"}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove.mutate(product.slug)}
                      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold ring-1 ring-border hover:bg-muted"
                    >
                      <Trash2 className="size-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
