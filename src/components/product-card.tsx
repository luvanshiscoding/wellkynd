import { Link } from "@tanstack/react-router";
import { formatINR, type Product } from "@/lib/products";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      to="/products/$slug"
      params={{ slug: product.slug }}
      className="group block"
    >
      <div className="mb-4 overflow-hidden rounded-2xl bg-card ring-1 ring-border/60">
        <img
          src={product.image}
          alt={product.name}
          loading="lazy"
          width={900}
          height={1100}
          className="aspect-[3/4] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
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