import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import { formatINR, type Product } from "@/lib/products";
import { useReveal } from "@/hooks/use-reveal";
import { cn } from "@/lib/utils";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { ref, inView } = useReveal<HTMLAnchorElement>();
  return (
    <Link
      to="/products/$slug"
      params={{ slug: product.slug }}
      ref={ref}
      className={cn("group block reveal", inView && "in-view")}
      style={{ animationDelay: `${(index % 4) * 90}ms` }}
    >
      <div className="relative mb-2 overflow-hidden rounded-xl bg-card ring-1 ring-border/60">
        {product.bestSeller ? (
          <span className="absolute right-1 top-1 z-10 inline-flex items-center gap-0.5 rounded-full bg-accent px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-widest text-accent-foreground shadow-sm ring-1 ring-black/5">
            <Star className="size-2 fill-current" aria-hidden />
            Bestseller
          </span>
        ) : null}
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          width={900}
          height={1100}
          className="aspect-square w-full object-cover transition-transform duration-700 group-hover:scale-[1.07] md:aspect-[4/5]"
        />
      </div>
      <div className="space-y-0.5">
        <p className="text-[9px] font-semibold uppercase tracking-widest text-accent">
          {product.category}
        </p>
        <h3 className="text-sm font-medium leading-tight text-foreground">{product.name}</h3>
        <p className="line-clamp-1 text-xs text-muted-foreground">{product.tagline}</p>
        <p className="text-xs font-semibold text-foreground">{formatINR(product.price)}</p>
      </div>
    </Link>
  );
}