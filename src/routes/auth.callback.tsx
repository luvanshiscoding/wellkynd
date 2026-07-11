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

function safeNext(next: string | undefined): string {
  if (!next) return "/";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}

function CallbackPage() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let target = safeNext(next);
    try {
      const saved = sessionStorage.getItem("pt.auth.next");
      if (saved && saved.startsWith("/") && !saved.startsWith("//")) target = saved;
      sessionStorage.removeItem("pt.auth.next");
    } catch {}

    let cancelled = false;
    const check = async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session) {
        void navigate({ to: target, replace: true });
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
          void navigate({ to: target, replace: true });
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