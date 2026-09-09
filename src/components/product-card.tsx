import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { formatINR, type Product } from "@/lib/products";
import { getProductImageSources } from "@/lib/product-images";
import { WishlistButton } from "@/components/wishlist-button";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

const SIZES = "(min-width: 1024px) 260px, (min-width: 640px) 33vw, 50vw";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { ref, inView } = useReveal<HTMLAnchorElement>();
  const sources = getProductImageSources(product.slug);
  const eager = index < 4;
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
          <span className="absolute right-0.5 top-0.5 z-10 inline-flex items-center gap-0.5 rounded-full bg-accent px-1 py-0.5 text-[7px] font-semibold uppercase tracking-widest text-accent-foreground shadow-sm ring-1 ring-black/5">
            <Star className="size-1.5 fill-current" aria-hidden />
            Bestseller
          </span>
        ) : null}
        <WishlistButton slug={product.slug} className="absolute bottom-1.5 right-1.5 z-10 shadow-sm" />
        <picture>
          {sources ? <source type="image/avif" srcSet={sources.avif} sizes={SIZES} /> : null}
          {sources ? <source type="image/webp" srcSet={sources.webp} sizes={SIZES} /> : null}
          <img
            src={product.image}
            alt={product.name}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : "auto"}
            decoding="async"
            width={400}
            height={300}
            className="aspect-[4/3] w-full bg-muted object-cover transition-transform duration-700 group-hover:scale-[1.05] md:aspect-[5/4]"
          />
        </picture>
      </div>
      <div className="space-y-0.5 md:space-y-0.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-accent md:text-[8px]">
          {product.category}
        </p>
        <h3 className="text-sm font-medium leading-tight text-foreground md:text-[11px]">{product.name}</h3>
        <p className="line-clamp-1 text-[11px] text-muted-foreground md:text-[9px]">{product.tagline}</p>
        <p className="text-sm font-semibold text-foreground md:text-[11px]">{formatINR(product.price)}</p>
      </div>
    </Link>
  );
}