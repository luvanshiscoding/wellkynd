import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Extra origins allowed to embed the site (e.g. a hosting provider's preview
// iframe during development). Configure with EXTRA_FRAME_ANCESTORS as a
// space-separated origin list; empty in production.
function extraFrameAncestors(): string {
  const configured = process.env["EXTRA_FRAME_ANCESTORS"]?.trim();
  if (configured) return ` ${configured}`;
  if (process.env["NODE_ENV"] !== "production") {
    return " https://*.lovable.app https://*.lovable.dev https://*.lovableproject.com";
  }
  return "";
}

// Baseline security headers. Kept deliberately compatible with the third
// parties the site depends on (Supabase, Razorpay, Google Maps, Groq).
function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  // Clickjacking protection via CSP so the editor/preview embedding still works.
  // X-Frame-Options SAMEORIGIN would break the preview iframe, and
  // Cross-Origin-Opener-Policy breaks the Google sign-in redirect back to the
  // app in Safari ("Navigation was blocked by Cross-Origin-Opener-Policy"),
  // so neither header is set.
  headers.delete("X-Frame-Options");
  headers.delete("Cross-Origin-Opener-Policy");
  headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self' https://*.supabase.co",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com https://maps.googleapis.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: blob: https://*.supabase.co https://images.unsplash.com https://maps.gstatic.com https://*.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.razorpay.com https://maps.googleapis.com https://api.groq.com",
      "frame-src 'self' https://api.razorpay.com https://*.lovable.app https://lovable.app https://*.lovable.dev https://*.lovableproject.com",
      "frame-ancestors 'self' https://*.lovable.app https://lovable.app https://*.lovable.dev https://lovableproject.com https://*.lovableproject.com",
      "object-src 'none'",
      "base-uri 'self'",
    ].join("; "),
  );
  headers.set(
    "Permissions-Policy",
    "geolocation=(self), camera=(), microphone=(), payment=(self), interest-cohort=()",
  );
  headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
