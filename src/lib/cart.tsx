import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { products, type Product } from "./products";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

type CartItem = { slug: string; qty: number };

type CartContextValue = {
  items: CartItem[];
  add: (slug: string, qty?: number) => void;
  remove: (slug: string) => void;
  setQty: (slug: string, qty: number) => void;
  clear: () => void;
  count: number;
  subtotal: number;
  detailedItems: Array<{ product: Product; qty: number; lineTotal: number }>;
};

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "pt.cart.v1";
const AUTH_MERGE_KEY = "pt.cart.merge-after-auth.v1";
const MAX_QTY_PER_ITEM = 10;

type StoredCart = CartItem[] | { items?: CartItem[]; ownerId?: string | null };

// Live stock overrides pulled from `product_overrides`. Populated by the
// CartProvider so cart operations respect admin-updated inventory even when
// items were added from a page that renders static product data (homepage).
let liveStockOverrides: Record<string, number> = {};

function maxQtyForSlug(slug: string) {
  const base = products.find((p) => p.slug === slug);
  const override = liveStockOverrides[slug];
  const stock = typeof override === "number" ? override : base?.stock ?? MAX_QTY_PER_ITEM;
  return Math.max(1, Math.min(MAX_QTY_PER_ITEM, stock));
}

function cleanQty(slug: string, qty: unknown) {
  const value = Math.floor(Number(qty));
  if (!Number.isFinite(value) || value <= 0) return 0;
  const max = maxQtyForSlug(slug);
  // Old cart bugs could persist impossible values like 99/8704 in the saved row.
  // Treat those as corrupt instead of showing the capped value to the customer.
  if (value > max) return 0;
  return value;
}

function sanitizeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const map = new Map<string, number>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const slug = typeof (item as CartItem).slug === "string" ? (item as CartItem).slug : null;
    if (!slug) continue;
    const qty = cleanQty(slug, (item as CartItem).qty);
    if (qty <= 0) continue;
    map.set(slug, Math.min(maxQtyForSlug(slug), (map.get(slug) ?? 0) + qty));
  }
  return Array.from(map, ([slug, qty]) => ({ slug, qty }));
}



function readStoredCart(): { items: CartItem[]; ownerId: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { items: [], ownerId: null };
    const parsed = JSON.parse(raw) as StoredCart;
    if (Array.isArray(parsed)) return { items: sanitizeCart(parsed), ownerId: null };
    return {
      items: sanitizeCart(parsed.items),
      ownerId: typeof parsed.ownerId === "string" ? parsed.ownerId : null,
    };
  } catch {
    return { items: [], ownerId: null };
  }
}

function writeStoredCart(items: CartItem[], ownerId: string | null) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ items, ownerId }));
  } catch {}
}

export function markCartForAuthMerge() {
  try {
    const { items, ownerId } = readStoredCart();
    if (items.length > 0 && !ownerId) sessionStorage.setItem(AUTH_MERGE_KEY, "1");
  } catch {}
}

function mergeCarts(a: CartItem[], b: CartItem[]): CartItem[] {
  const map = new Map<string, number>();
  for (const it of [...a, ...b]) {
    const qty = cleanQty(it.slug, it.qty);
    if (qty <= 0) continue;
    map.set(it.slug, Math.min(maxQtyForSlug(it.slug), (map.get(it.slug) ?? 0) + qty));
  }
  return Array.from(map, ([slug, qty]) => ({ slug, qty })).filter((i) => i.qty > 0);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const localOwnerRef = useRef<string | null>(null);
  const latestItemsRef = useRef<CartItem[]>([]);
  const skipNextWriteRef = useRef(false);
  const syncedUserRef = useRef<string | null>(null);

  // Keep the shared stock override map in sync with the same query the
  // storefront uses so admin stock edits apply to add-to-cart everywhere.
  const { data: overridesData } = useQuery({
    queryKey: ["product-overrides"],
    queryFn: async () => {
      const { data } = await supabase.from("product_overrides").select("slug, stock");
      return data ?? [];
    },
    staleTime: 30_000,
  });
  useEffect(() => {
    const next: Record<string, number> = {};
    for (const row of overridesData ?? []) {
      const r = row as { slug?: string; stock?: number | null };
      if (r.slug && typeof r.stock === "number") next[r.slug] = r.stock;
    }
    liveStockOverrides = next;
    // Re-cap any existing cart lines to respect the latest stock.
    setItems((prev) => {
      let changed = false;
      const capped = prev
        .map((i) => {
          const max = maxQtyForSlug(i.slug);
          if (i.qty > max) { changed = true; return { ...i, qty: max }; }
          return i;
        })
        .filter((i) => i.qty > 0);
      return changed ? capped : prev;
    });
  }, [overridesData]);

  useEffect(() => {
    const stored = readStoredCart();
    localOwnerRef.current = stored.ownerId;
    latestItemsRef.current = stored.items;
    setItems(stored.items);
    setHydrated(true);
  }, []);

  useEffect(() => {
    latestItemsRef.current = items;
  }, [items]);

  useEffect(() => {
    if (!hydrated) return;
    writeStoredCart(items, userIdRef.current);
  }, [items, hydrated]);

  // Sync with server cart while signed in.
  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;

    async function loadRemote(userId: string, mergeLocal: boolean) {
      userIdRef.current = userId;
      const { data } = await supabase.from("user_carts").select("items").eq("user_id", userId).maybeSingle();
      if (cancelled) return;
      const remote = sanitizeCart(data?.items);
      const local = mergeLocal ? sanitizeCart(latestItemsRef.current) : [];
      const next = mergeLocal ? mergeCarts(local, remote) : remote;
      localOwnerRef.current = userId;
      // Only skip the next write if the remote was already clean. If we
      // sanitized/capped anything, allow the write-back to heal the row.
      const sameAsRemote =
        !mergeLocal &&
        remote.length === (Array.isArray(data?.items) ? (data!.items as CartItem[]).length : 0) &&
        next.every((it, idx) => {
          const raw = (data!.items as CartItem[])[idx];
          return raw && raw.slug === it.slug && raw.qty === it.qty;
        });
      skipNextWriteRef.current = sameAsRemote;
      latestItemsRef.current = next;
      setItems(next);
      if (mergeLocal) {
        // Only write back when we actually merged — a plain adoption doesn't need a round-trip.
        await supabase.from("user_carts").upsert({ user_id: userId, items: next });
      }
      syncedUserRef.current = userId;
      try {
        sessionStorage.removeItem(AUTH_MERGE_KEY);
      } catch {}
    }

    void (async () => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id;
      if (!uid) return;
      let shouldMerge = false;
      try {
        shouldMerge =
          sessionStorage.getItem(AUTH_MERGE_KEY) === "1" &&
          localOwnerRef.current !== uid &&
          latestItemsRef.current.length > 0;
      } catch {}
      // Existing session on load: adopt server cart as source of truth. Never merge,
      // because `items` may already reflect a previous adoption from the same user.
      if (syncedUserRef.current !== uid) void loadRemote(uid, shouldMerge);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user?.id ?? null;
      if (event === "SIGNED_IN" && uid) {
        // True sign-in transition — merge guest cart into remote once per user.
        let shouldMerge = false;
        try {
          shouldMerge =
            sessionStorage.getItem(AUTH_MERGE_KEY) === "1" &&
            localOwnerRef.current !== uid &&
            latestItemsRef.current.length > 0;
        } catch {}
        if (syncedUserRef.current !== uid) void loadRemote(uid, shouldMerge);
      }
      if (event === "SIGNED_OUT") {
        userIdRef.current = null;
        localOwnerRef.current = null;
        syncedUserRef.current = null;
        latestItemsRef.current = [];
        setItems([]);
      }
      // Ignore INITIAL_SESSION / TOKEN_REFRESHED / USER_UPDATED — those fire on
      // every mount/tab-focus and would re-merge the same items into themselves.
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
    // Only wire once after hydration; syncOnSignIn reads latest `items` via closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Debounce-write to server while signed in.
  useEffect(() => {
    if (!hydrated) return;
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    const userId = userIdRef.current;
    if (!userId) return;
    const t = setTimeout(() => {
      void supabase.from("user_carts").upsert({ user_id: userId, items });
    }, 500);
    return () => clearTimeout(t);
  }, [items, hydrated]);

  const value = useMemo<CartContextValue>(() => {
    const detailedItems = items
      .map((i) => {
        const product = products.find((p) => p.slug === i.slug);
        if (!product) return null;
        return { product, qty: i.qty, lineTotal: product.price * i.qty };
      })
      .filter((v): v is { product: Product; qty: number; lineTotal: number } => v !== null);
    return {
      items,
      add: (slug, qty = 1) =>
        setItems((prev) => {
          const existing = prev.find((i) => i.slug === slug);
          const clean = Math.max(1, Math.min(maxQtyForSlug(slug), Math.floor(Number(qty) || 1)));
          if (existing) {
            return prev.map((i) => (i.slug === slug ? { ...i, qty: Math.min(maxQtyForSlug(slug), i.qty + clean) } : i));
          }
          return [...prev, { slug, qty: clean }];
        }),
      remove: (slug) => setItems((prev) => prev.filter((i) => i.slug !== slug)),
      setQty: (slug, qty) =>
        setItems((prev) =>
          qty <= 0
            ? prev.filter((i) => i.slug !== slug)
            : prev.map((i) => (i.slug === slug ? { ...i, qty: Math.min(maxQtyForSlug(slug), qty) } : i)),
        ),
      clear: () => setItems([]),
      count: detailedItems.reduce((s, i) => s + i.qty, 0),
      subtotal: detailedItems.reduce((s, i) => s + i.lineTotal, 0),
      detailedItems,
    };
  }, [items]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}