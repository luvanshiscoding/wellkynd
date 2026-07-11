import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminListProductOverrides, adminUpsertProductOverride } from "@/lib/admin.functions";
import { products, formatINR } from "@/lib/products";

export const Route = createFileRoute("/_authenticated/_admin/products")({
  head: () => ({ meta: [{ title: "Admin — Products" }, { name: "robots", content: "noindex" }] }),
  component: AdminProducts,
});

type Row = { slug: string; price_inr: number | null; stock: number | null; active: boolean };

function AdminProducts() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin", "product-overrides"],
    queryFn: () => adminListProductOverrides(),
  });
  const upsert = useMutation({
    mutationFn: (v: Row) => adminUpsertProductOverride({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "product-overrides"] }),
  });

  const overridesMap = useMemo(() => {
    const m = new Map<string, Row>();
    for (const o of data?.overrides ?? []) m.set(o.slug, o as Row);
    return m;
  }, [data]);

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Override catalog price, stock, or availability without a redeploy. Leaving a value blank keeps the catalog default.
      </p>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-border/60">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-widest">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Catalog</th>
              <th className="p-3">Price override (₹)</th>
              <th className="p-3">Stock override</th>
              <th className="p-3">Active</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {products.map((p) => (
              <ProductRow
                key={p.slug}
                slug={p.slug}
                name={p.name}
                defaultPrice={p.price}
                defaultStock={p.stock}
                override={overridesMap.get(p.slug)}
                onSave={(v) => upsert.mutate(v)}
                saving={upsert.isPending}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProductRow({
  slug, name, defaultPrice, defaultStock, override, onSave, saving,
}: {
  slug: string; name: string; defaultPrice: number; defaultStock: number;
  override?: Row; onSave: (v: Row) => void; saving: boolean;
}) {
  const [price, setPrice] = useState<string>(override?.price_inr?.toString() ?? "");
  const [stock, setStock] = useState<string>(override?.stock?.toString() ?? "");
  const [active, setActive] = useState<boolean>(override?.active ?? true);

  return (
    <tr>
      <td className="p-3 font-medium">{name}</td>
      <td className="p-3 text-xs text-muted-foreground">
        {formatINR(defaultPrice)}<br />stock {defaultStock}
      </td>
      <td className="p-3">
        <input
          type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)}
          className="w-28 rounded-lg bg-background px-2 py-1 text-sm ring-1 ring-border"
          placeholder={String(defaultPrice)}
        />
      </td>
      <td className="p-3">
        <input
          type="number" min={0} value={stock} onChange={(e) => setStock(e.target.value)}
          className="w-24 rounded-lg bg-background px-2 py-1 text-sm ring-1 ring-border"
          placeholder={String(defaultStock)}
        />
      </td>
      <td className="p-3">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
      </td>
      <td className="p-3 text-right">
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave({
            slug,
            price_inr: price === "" ? null : Number(price),
            stock: stock === "" ? null : Number(stock),
            active,
          })}
          className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60"
        >
          Save
        </button>
      </td>
    </tr>
  );
}