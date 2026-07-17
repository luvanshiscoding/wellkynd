import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Star, Trash2, Award } from "lucide-react";
import {
  adminDeleteProduct,
  adminListProductOverrides,
  adminUpsertProductOverride,
} from "@/lib/admin.functions";
import { products as staticProducts, formatINR, type Product } from "@/lib/products";
import { mergeProducts, type ProductOverride } from "@/lib/effective-products";

export const Route = createFileRoute("/_authenticated/admin/products")({
  head: () => ({ meta: [{ title: "Admin — Products" }, { name: "robots", content: "noindex" }] }),
  component: AdminProducts,
});

type FormState = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  image_url: string;
  price: string;
  stock: string;
  benefits: string;
  ingredients: string;
  usage: string;
  active: boolean;
  featured: boolean;
  bestSeller: boolean;
};

const EMPTY: FormState = {
  slug: "",
  name: "",
  tagline: "",
  description: "",
  category: "Gut Health",
  image_url: "",
  price: "",
  stock: "",
  benefits: "",
  ingredients: "",
  usage: "",
  active: true,
  featured: false,
  bestSeller: false,
};

function AdminProducts() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["admin", "product-overrides"],
    queryFn: () => adminListProductOverrides(),
  });
  const overrides = (data?.overrides ?? []) as unknown as ProductOverride[];
  const merged = useMemo(() => mergeProducts(overrides), [overrides]);
  const overridesMap = useMemo(() => {
    const m = new Map<string, ProductOverride>();
    for (const o of overrides) m.set(o.slug, o);
    return m;
  }, [overrides]);

  const [editing, setEditing] = useState<FormState | null>(null);
  // Pending changes for quick toggles (slug => { featured?: boolean; bestSeller?: boolean })
  const [pending, setPending] = useState<Map<string, { featured?: boolean; bestSeller?: boolean }>>(new Map());

  const upsert = useMutation({
    mutationFn: (v: {
      slug: string;
      price_inr: number | null;
      stock: number | null;
      active: boolean;
      name?: string | null;
      tagline?: string | null;
      description?: string | null;
      category?: string | null;
      image_url?: string | null;
      benefits?: string[] | null;
      ingredients?: string[] | null;
      usage?: string | null;
      deleted?: boolean;
      featured?: boolean;
      best_seller?: boolean | null;
    }) => adminUpsertProductOverride({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "product-overrides"] });
      qc.invalidateQueries({ queryKey: ["product-overrides"] });
      setEditing(null);
    },
  });
  const del = useMutation({
    mutationFn: (slug: string) => adminDeleteProduct({ data: { slug } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "product-overrides"] });
      qc.invalidateQueries({ queryKey: ["product-overrides"] });
    },
  });

  function openEdit(p: Product) {
    const o = overridesMap.get(p.slug);
    setEditing({
      slug: p.slug,
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      category: p.category,
      image_url: o?.image_url ?? (typeof p.image === "string" ? p.image : ""),
      price: String(p.price),
      stock: String(p.stock),
      benefits: (p.benefits ?? []).join("\n"),
      ingredients: (p.ingredients ?? []).join("\n"),
      usage: p.usage,
      active: o?.active ?? true,
      featured: p.featured ?? false,
      bestSeller: p.bestSeller ?? false,
    });
  }

  function openNew() {
    setEditing({ ...EMPTY });
  }

  function handleSave(f: FormState) {
    const slug = f.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-");
    if (!slug) return;
    upsert.mutate({
      slug,
      name: f.name.trim() || null,
      tagline: f.tagline.trim() || null,
      description: f.description.trim() || null,
      category: f.category.trim() || null,
      image_url: f.image_url.trim() || null,
      price_inr: f.price === "" ? null : Number(f.price),
      stock: f.stock === "" ? null : Number(f.stock),
      benefits: f.benefits.split("\n").map((s) => s.trim()).filter(Boolean),
      ingredients: f.ingredients.split("\n").map((s) => s.trim()).filter(Boolean),
      usage: f.usage.trim() || null,
      active: f.active,
      deleted: false,
      featured: f.featured,
      best_seller: f.bestSeller,
    });
  }

  function setPendingToggle(p: Product, patch: { featured?: boolean; bestSeller?: boolean }) {
    setPending((prev) => {
      const newPending = new Map(prev);
      const current = newPending.get(p.slug) || {};
      newPending.set(p.slug, { ...current, ...patch });
      return newPending;
    });
  }

  function savePending() {
    // Iterate all pending changes and upsert each
    pending.forEach((patch, slug) => {
      const p = merged.find((m) => m.slug === slug);
      if (!p) return;
      upsert.mutate({
        slug,
        // Preserve current values (send nulls so overrides fall back to static base)
        price_inr: null,
        stock: null,
        active: overridesMap.get(slug)?.active ?? true,
        deleted: false,
        featured: patch.featured ?? p.featured ?? false,
        best_seller: patch.bestSeller ?? p.bestSeller ?? false,
      });
    });
    setPending(new Map());
  }

  function cancelPending() {
    setPending(new Map());
  }

  // All slugs: static + any override (including new products)
  const allSlugs = new Set<string>([
    ...staticProducts.map((p) => p.slug),
    ...overrides.map((o) => o.slug),
  ]);
  const rows = Array.from(allSlugs).map((slug) => {
    const shown = merged.find((m) => m.slug === slug);
    const base = staticProducts.find((p) => p.slug === slug);
    const o = overridesMap.get(slug);
    return { slug, shown, base, override: o };
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Full product management: edit name, description, price, stock, or delete. Add brand-new products with the button on the right.
        </p>
        <div className="flex gap-2">
          {pending.size > 0 && (
            <>
              <button
                type="button"
                onClick={cancelPending}
                className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ring-1 ring-border hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePending}
                disabled={upsert.isPending}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
              >
                Save ({pending.size} {pending.size === 1 ? "change" : "changes"})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            <Plus className="size-4" /> Add product
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-border/60">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-widest">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Status</th>
              <th className="p-3">Display</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {rows.map(({ slug, shown, base, override }) => {
              const display = shown ?? base;
              const deleted = override?.deleted;
              const inactive = override?.active === false;
              const pendingChange = pending.get(slug);
              // Compute shown state based on pending
              const shownFeatured = pendingChange?.featured ?? display?.featured;
              const shownBestseller = pendingChange?.bestSeller ?? display?.bestSeller;
              const hasPending = !!pendingChange;
              return (
                <tr key={slug} className={`${deleted ? "opacity-50" : ""} ${hasPending ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <div className="font-medium">{display?.name ?? override?.name ?? slug}</div>
                      {hasPending ? <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">Pending</span> : null}
                    </div>
                    <div className="text-xs text-muted-foreground">{slug}</div>
                  </td>
                  <td className="p-3">{display ? formatINR(display.price) : "—"}</td>
                  <td className="p-3">
                    {display?.stock ?? 0}
                    {display && display.stock <= 10 && display.stock > 0 ? (
                      <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">low</span>
                    ) : null}
                    {display && display.stock === 0 ? (
                      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold">sold out</span>
                    ) : null}
                  </td>
                  <td className="p-3 text-xs">
                    {deleted ? "Deleted" : inactive ? "Hidden" : "Active"}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        title="Toggle Featured"
                        disabled={!display || deleted}
                        onClick={() => display && setPendingToggle(display, { featured: !shownFeatured })}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ring-1 transition-colors disabled:opacity-50 ${
                          shownFeatured
                            ? "bg-primary text-primary-foreground ring-primary"
                            : "bg-background ring-border hover:bg-muted"
                        }`}
                      >
                        <Star className="size-3" /> Featured
                      </button>
                      <button
                        type="button"
                        title="Toggle Bestseller"
                        disabled={!display || deleted}
                        onClick={() => display && setPendingToggle(display, { bestSeller: !shownBestseller })}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ring-1 transition-colors disabled:opacity-50 ${
                          shownBestseller
                            ? "bg-accent text-accent-foreground ring-accent"
                            : "bg-background ring-border hover:bg-muted"
                        }`}
                      >
                        <Award className="size-3" /> Bestseller
                      </button>
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => display && openEdit(display)}
                      disabled={!display}
                      className="mr-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-border hover:bg-muted disabled:opacity-50"
                    >
                      <Pencil className="size-3" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={del.isPending || deleted}
                      onClick={() => {
                        if (confirm(`Delete ${display?.name ?? slug}? It will be hidden from the shop.`)) {
                          del.mutate(slug);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold text-destructive ring-1 ring-destructive/40 hover:bg-destructive/10 disabled:opacity-50"
                    >
                      <Trash2 className="size-3" /> Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing ? (
        <ProductEditor
          value={editing}
          onChange={setEditing}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
          saving={upsert.isPending}
          isNew={!staticProducts.some((p) => p.slug === editing.slug) && !overridesMap.has(editing.slug)}
          error={upsert.error instanceof Error ? upsert.error.message : null}
        />
      ) : null}
    </div>
  );
}

function ProductEditor({
  value, onChange, onCancel, onSave, saving, isNew, error,
}: {
  value: FormState;
  onChange: (v: FormState) => void;
  onCancel: () => void;
  onSave: (v: FormState) => void;
  saving: boolean;
  isNew: boolean;
  error: string | null;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur-sm" role="dialog">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-card p-6 ring-1 ring-border/60">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-medium">{isNew ? "Add product" : "Edit product"}</h3>
          <button type="button" onClick={onCancel} className="text-sm text-muted-foreground hover:text-foreground">Close</button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <F label="Slug (URL)" value={value.slug} onChange={(v) => onChange({ ...value, slug: v })} disabled={!isNew} />
          <F label="Name" value={value.name} onChange={(v) => onChange({ ...value, name: v })} />
          <F label="Tagline" value={value.tagline} onChange={(v) => onChange({ ...value, tagline: v })} />
          <F label="Category" value={value.category} onChange={(v) => onChange({ ...value, category: v })} />
          <F label="Price (₹)" value={value.price} onChange={(v) => onChange({ ...value, price: v.replace(/[^0-9]/g, "") })} />
          <F label="Stock" value={value.stock} onChange={(v) => onChange({ ...value, stock: v.replace(/[^0-9]/g, "") })} />
          <div className="sm:col-span-2"><F label="Image URL" value={value.image_url} onChange={(v) => onChange({ ...value, image_url: v })} /></div>
          <div className="sm:col-span-2"><T label="Description" value={value.description} onChange={(v) => onChange({ ...value, description: v })} rows={3} /></div>
          <T label="Benefits (one per line)" value={value.benefits} onChange={(v) => onChange({ ...value, benefits: v })} rows={4} />
          <T label="Ingredients (one per line)" value={value.ingredients} onChange={(v) => onChange({ ...value, ingredients: v })} rows={4} />
          <div className="sm:col-span-2"><T label="Usage" value={value.usage} onChange={(v) => onChange({ ...value, usage: v })} rows={2} /></div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.active} onChange={(e) => onChange({ ...value, active: e.target.checked })} />
            Visible on shop
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.featured} onChange={(e) => onChange({ ...value, featured: e.target.checked })} />
            Show as Featured on homepage
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.bestSeller} onChange={(e) => onChange({ ...value, bestSeller: e.target.checked })} />
            Mark as Bestseller
          </label>
        </div>
        {error ? <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm ring-1 ring-border">Cancel</button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(value)}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

function F({ label, value, onChange, disabled }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
        className="w-full rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border disabled:opacity-60" />
    </label>
  );
}
function T({ label, value, onChange, rows }: { label: string; value: string; onChange: (v: string) => void; rows: number }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{label}</span>
      <textarea value={value} rows={rows} onChange={(e) => onChange(e.target.value)}
        className="w-full resize-y rounded-lg bg-background px-3 py-2 text-sm ring-1 ring-border" />
    </label>
  );
}