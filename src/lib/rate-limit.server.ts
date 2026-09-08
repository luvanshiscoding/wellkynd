// Server-side rate limiting backed by Postgres (public.rate_limit_hit).
// Never trust client counters — every check runs on the server with
// service_role credentials.

export class RateLimitError extends Error {
  readonly status = 429;
  constructor(message = "Too many requests. Please slow down and try again shortly.") {
    super(message);
    this.name = "RateLimitError";
  }
}

/** Best-effort caller identity: authenticated user id, else client IP. */
export function identityFromRequest(request: Request | null | undefined, userId?: string | null): string {
  if (userId) return `user:${userId}`;
  const h = request?.headers;
  const ip =
    h?.get("cf-connecting-ip") ||
    h?.get("x-real-ip") ||
    h?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return `ip:${ip}`;
}

/** Returns true when the request is within the limit. Fails open on infra errors. */
export async function checkRateLimit(
  bucket: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as unknown as {
      rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("rate_limit_hit", {
      _bucket: bucket,
      _identity: identity,
      _limit: limit,
      _window_seconds: windowSeconds,
    });
    if (error) {
      console.error("[rate-limit] backend error", error);
      return true; // fail open: never break checkout/chat on infra failure
    }
    return data !== false;
  } catch (e) {
    console.error("[rate-limit] unavailable", e);
    return true;
  }
}

export async function enforceRateLimit(
  bucket: string,
  identity: string,
  limit: number,
  windowSeconds: number,
  message?: string,
): Promise<void> {
  const ok = await checkRateLimit(bucket, identity, limit, windowSeconds);
  if (!ok) throw new RateLimitError(message);
}

/** Reads the current request inside a server function, when available. */
export async function currentRequest(): Promise<Request | null> {
  try {
    const mod = (await import("@tanstack/react-start/server")) as unknown as {
      getRequest?: () => Request;
    };
    return mod.getRequest?.() ?? null;
  } catch {
    return null;
  }
}
