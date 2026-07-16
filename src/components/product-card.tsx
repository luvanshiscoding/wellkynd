import { Link } from "@tanstack/react-router";
import { Heart, Star } from "lucide-react";
import { formatINR, type Product } from "@/lib/products";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";
import { useWishlist } from "@/lib/wishlist";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { ref, inView } = useReveal<HTMLAnchorElement>();
  const { has, toggle } = useWishlist();
  const saved = has(product.slug);
  return (
    <Link
      to="/products/$slug"
      params={{ slug: product.slug }}
      ref={ref}
      className={cn("group block reveal", inView && "in-view")}
      style={{ animationDelay: `${(index % 4) * 90}ms` }}
    >
      <div className="relative mb-1.5 overflow-hidden rounded-lg bg-card ring-1 ring-border/60">
        {product.bestSeller ? (
          <span className="absolute right-1 top-1 z-10 inline-flex items-center gap-0.5 rounded-full bg-accent px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-widest text-accent-foreground shadow-sm ring-1 ring-black/5">
            <Star className="size-2 fill-current" aria-hidden />
            Bestseller
          </span>
        ) : null}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggle(product.slug);
          }}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={saved}
          className={cn(
            "absolute left-1 top-1 z-10 grid size-7 place-items-center rounded-full bg-background/85 text-foreground/80 shadow-sm ring-1 ring-black/5 backdrop-blur transition-colors hover:bg-background",
            saved && "text-[var(--destructive,#c0392b)]",
          )}
        >
          <Heart className={cn("size-3.5", saved && "fill-current")} aria-hidden />
        </button>
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          width={900}
          height={1100}
          className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-[1.07] md:aspect-[3/2]"
        />
      </div>
      <div className="space-y-0">
        <p className="text-[8px] font-semibold uppercase tracking-widest text-accent">
          {product.category}
        </p>
        <h3 className="text-xs font-medium leading-tight text-foreground">{product.name}</h3>
        <p className="text-[11px] text-muted-foreground">{product.tagline}</p>
        <p className="text-[11px] font-semibold text-foreground">{formatINR(product.price)}</p>
      </div>
    </Link>
  );
}