import { useEffect } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { clearPostAuthTarget, peekPostAuthTarget } from "@/lib/post-auth";

/**
 * Safety net for post sign-in navigation. If a sign-in flow (Google popup,
 * magic link, a guard bounce) lands the visitor on the homepage or the
 * sign-in page while a remembered destination exists, take them there.
 */
let handled = false;

export function PostAuthRedirect() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (pathname !== "/" && pathname !== "/auth") return;
    let cancelled = false;

    const attempt = async () => {
      if (handled) return;
      const target = peekPostAuthTarget();
      if (!target) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      handled = true;
      clearPostAuthTarget();
      if (target !== pathname) void navigate({ to: target, replace: true });
    };

    void attempt();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") void attempt();
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [navigate, pathname]);

  return null;
}
