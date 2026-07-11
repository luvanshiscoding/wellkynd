import { Link } from "@tanstack/react-router";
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
      <div className="mb-4 overflow-hidden rounded-2xl bg-card ring-1 ring-border/60">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          decoding="async"
          width={900}
          height={1100}
          className="aspect-[3/4] w-full object-cover transition-transform duration-700 group-hover:scale-[1.07]"
        />
      </div>
      <div className="space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-accent">
          {product.category}
        </p>
        <h3 className="text-base font-medium text-foreground">{product.name}</h3>
        <p className="text-sm text-muted-foreground">{product.tagline}</p>
        <p className="pt-1 text-sm font-semibold text-foreground">{formatINR(product.price)}</p>
      </div>
    </Link>
  );
}