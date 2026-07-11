import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { products, type Product } from "./products";
import { supabase } from "@/integrations/supabase/client";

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
const MAX_QTY_PER_ITEM = 99;

type StoredCart = CartItem[] | { items?: CartItem[]; ownerId?: string | null };

function sanitizeCart(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  const map = new Map<string, number>();
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const slug = typeof (item as CartItem).slug === "string" ? (item as CartItem).slug : null;
    const qty = Math.max(0, Math.floor(Number((item as CartItem).qty)));
    if (!slug || qty <= 0) continue;
    map.set(slug, Math.min(MAX_QTY_PER_ITEM, (map.get(slug) ?? 0) + qty));
  }
  return Array.from(map, ([slug, qty]) => ({ slug, qty }));
}

function _unused_sanitize(value: unknown) {
  return Array.isArray(value) ? value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const slug = typeof (item as CartItem).slug === "string" ? (item as CartItem).slug : null;
      const qty = Math.max(0, Math.floor(Number((item as CartItem).qty)));
      return slug && qty > 0 ? { slug, qty } : null;
    })
    .filter((item): item is CartItem => item !== null) : [];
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
    const { items } = readStoredCart();
    if (items.length > 0) sessionStorage.setItem(AUTH_MERGE_KEY, "1");
  } catch {}
}

function mergeCarts(a: CartItem[], b: CartItem[]): CartItem[] {
  const map = new Map<string, number>();
  for (const it of [...a, ...b]) {
    map.set(it.slug, Math.min(MAX_QTY_PER_ITEM, (map.get(it.slug) ?? 0) + Math.max(0, Math.floor(it.qty))));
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
      const next = mergeLocal ? mergeCarts(latestItemsRef.current, remote) : remote;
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
        shouldMerge = sessionStorage.getItem(AUTH_MERGE_KEY) === "1" && localOwnerRef.current !== uid;
      } catch {}
      // Existing session on load: adopt server cart as source of truth. Never merge,
      // because `items` may already reflect a previous adoption from the same user.
      if (syncedUserRef.current !== uid) void loadRemote(uid, shouldMerge);
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const uid = session?.user?.id ?? null;
      if (event === "SIGNED_IN" && uid) {
        // True sign-in transition — merge guest cart into remote once per user.
        if (syncedUserRef.current !== uid) void loadRemote(uid, localOwnerRef.current !== uid);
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
          if (existing) {
            return prev.map((i) => (i.slug === slug ? { ...i, qty: Math.min(MAX_QTY_PER_ITEM, i.qty + qty) } : i));
          }
          return [...prev, { slug, qty: Math.min(MAX_QTY_PER_ITEM, Math.max(1, qty)) }];
        }),
      remove: (slug) => setItems((prev) => prev.filter((i) => i.slug !== slug)),
      setQty: (slug, qty) =>
        setItems((prev) =>
          qty <= 0
            ? prev.filter((i) => i.slug !== slug)
            : prev.map((i) => (i.slug === slug ? { ...i, qty: Math.min(MAX_QTY_PER_ITEM, qty) } : i)),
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