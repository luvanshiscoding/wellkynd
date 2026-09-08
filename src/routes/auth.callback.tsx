import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const searchSchema = z.object({
  next: z.string().optional(),
});

export const Route = createFileRoute("/auth/callback")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Signing you in…" }, { name: "robots", content: "noindex" }] }),
  component: CallbackPage,
});

// Only ever redirect to a same-origin path. Anything protocol-relative,
// absolute, backslash-escaped or control-character laden goes to "/".
function safeNext(next: string | undefined): string {
  if (!next) return "/";
  const value = next.trim();
  if (!value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/";
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(value)) return "/";
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}

function CallbackPage() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let target = safeNext(next);
    try {
      const saved = sessionStorage.getItem("pt.auth.next");
      if (saved) {
        const safeSaved = safeNext(saved);
        if (safeSaved !== "/") target = safeSaved;
      }
      sessionStorage.removeItem("pt.auth.next");
    } catch {}

    const finish = (session: unknown) => {
      // If this page is running inside the Google-OAuth popup opened from
      // /auth, hand the tokens back to the opener (Safari and the editor
      // preview can isolate the popup's storage), then close.
      try {
        if (session && window.opener && window.opener !== window) {
          const s = session as { access_token?: string; refresh_token?: string };
          window.opener.postMessage(
            {
              type: "wk-oauth-session",
              access_token: s.access_token,
              refresh_token: s.refresh_token,
            },
            window.location.origin,
          );
          setTimeout(() => window.close(), 150);
          return;
        }
      } catch {}
      void navigate({ to: target, replace: true });
    };


    let cancelled = false;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) {
        finish(data.session);
        return true;
      }
      return false;
    };

    void (async () => {
      if (await check()) return;
      const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
        if (cancelled) return;
        if (s) {
          sub.subscription.unsubscribe();
          finish(s);
        }
      });
      setTimeout(() => {
        if (cancelled) return;
        void (async () => {
          const ok = await check();
          if (!ok && !cancelled) setError("We couldn't complete sign-in. Please try again.");
        })();
      }, 4000);
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate, next]);

  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      {error ? (
        <>
          <h1 className="text-xl font-medium">Sign-in didn't complete</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Signing you in…</p>
      )}
    </div>
  );
}