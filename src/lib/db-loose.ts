// The generated Supabase types are regenerated from the hosted schema and do
// not yet include the wishlist / review / coupon tables added by
// supabase/wishlist-reviews-coupons.sql. These helpers give those queries a
// permissive but explicit shape without weakening types elsewhere.

type Result<T> = Promise<{ data: T | null; error: unknown }>;

export type LooseQuery = {
  select: (cols: string) => LooseQuery;
  insert: (values: unknown) => LooseQuery & Result<unknown>;
  upsert: (values: unknown, options?: unknown) => LooseQuery & Result<unknown>;
  delete: () => LooseQuery;
  eq: (col: string, value: unknown) => LooseQuery;
  order: (col: string, options?: { ascending?: boolean }) => LooseQuery;
  limit: (n: number) => LooseQuery;
  maybeSingle: () => Result<Record<string, unknown>>;
} & Result<unknown[]>;

export type LooseClient = {
  from: (table: string) => LooseQuery;
  rpc: (fn: string, args?: Record<string, unknown>) => Result<unknown>;
};

export function loose(client: unknown): LooseClient {
  return client as unknown as LooseClient;
}
