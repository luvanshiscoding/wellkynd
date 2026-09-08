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

/**
 * Best-effort caller identity: authenticated user id, else client IP.
 *
 * Header trust hierarchy (most trustworthy first):
 *  1. cf-connecting-ip  — injected by Cloudflare; cannot be set by end-users.
 *  2. x-real-ip         — set by trusted reverse proxies (nginx, Caddy).
 *  3. x-forwarded-for   — CAN be spoofed when there is no reverse proxy that
 *     strips/overrides the header. We take the *last* value (the one appended
 *     by the most recent trusted hop) rather than the first, which a client
 *     can freely set.
 *
 * If you deploy behind Cloudflare, (1) is authoritative and (3) is ignored.
 * If you deploy bare (e.g. `wrangler dev`), there is no reliable IP header,
 * but rate limiting still works because authenticated requests use user id.
 */
export function identityFromRequest(request: Request | null | undefined, userId?: string | null): string {
  if (userId) return `user:${userId}`;
  const h = request?.headers;
  // Cloudflare always sets this; cannot be forged by the client.
  const cfIp = h?.get("cf-connecting-ip");
  if (cfIp) return `ip:${cfIp}`;
  // Trusted reverse-proxy header (nginx proxy_set_header X-Real-IP $remote_addr).
  const realIp = h?.get("x-real-ip");
  if (realIp) return `ip:${realIp}`;
  // Fallback: take the rightmost (most-recently-appended) x-forwarded-for entry,
  // which is the one added by the last network hop we actually trust.
  const xff = h?.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
    const ip = parts[parts.length - 1]; // rightmost = most trusted hop
    if (ip) return `ip:${ip}`;
  }
  return "ip:unknown";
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
