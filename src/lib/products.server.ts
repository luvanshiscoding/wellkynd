// Authoritative product data for server-side pricing decisions.
// The database (product_overrides) always wins; the static catalogue is only a
// fallback for descriptive fields. Clients never supply prices.
import { products as staticProducts } from "./products";

export type AuthoritativeProduct = {
  slug: string;
  name: string;
  price: number;
  stock: number | null; // null = untracked / unlimited
  active: boolean;
};

type OverrideRow = {
  slug: string;
  name: string | null;
  price_inr: number | null;
  stock: number | null;
  active: boolean | null;
  deleted: boolean | null;
};

export async function loadAuthoritativeProducts(): Promise<Map<string, AuthoritativeProduct>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("product_overrides")
    .select("slug, name, price_inr, stock, active, deleted");
  if (error) throw new Error("Could not load product catalogue");

  const rows = (data ?? []) as unknown as OverrideRow[];
  const map = new Map<string, AuthoritativeProduct>();

  for (const base of staticProducts) {
    map.set(base.slug, {
      slug: base.slug,
      name: base.name,
      price: base.price,
      stock: base.stock,
      active: true,
    });
  }

  for (const row of rows) {
    const base = map.get(row.slug);
    if (row.deleted) {
      map.delete(row.slug);
      continue;
    }
    const price = row.price_inr ?? base?.price;
    if (price == null) continue; // admin-created product without a price is not sellable
    map.set(row.slug, {
      slug: row.slug,
      name: row.name ?? base?.name ?? row.slug,
      price,
      stock: row.stock ?? null,
      active: row.active !== false,
    });
  }

  return map;
}

export type PricedLine = { slug: string; qty: number; price: number; name: string };

export function priceCart(
  catalogue: Map<string, AuthoritativeProduct>,
  items: Array<{ slug: string; qty: number }>,
): { lines: PricedLine[]; subtotal: number; shipping: number; total: number } {
  const lines: PricedLine[] = [];
  let subtotal = 0;

  for (const item of items) {
    const p = catalogue.get(item.slug);
    if (!p) throw new Error(`This item is no longer available: ${item.slug}`);
    if (!p.active) throw new Error(`${p.name} is currently unavailable.`);
    const qty = Math.max(1, Math.min(50, Math.floor(item.qty)));
    if (p.stock != null && p.stock < qty) {
      throw new Error(
        p.stock === 0 ? `${p.name} is out of stock.` : `Only ${p.stock} left of ${p.name}.`,
      );
    }
    subtotal += p.price * qty;
    lines.push({ slug: p.slug, qty, price: p.price, name: p.name });
  }

  const shipping = subtotal >= 1500 || subtotal === 0 ? 0 : 99;
  return { lines, subtotal, shipping, total: subtotal + shipping };
}
