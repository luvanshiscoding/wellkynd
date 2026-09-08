import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      // Only ever pass a plain in-app path, never a URL that already points at
      // /auth — otherwise the `next` value nests on itself on repeat bounces.
      const raw = `${location.pathname}${location.searchStr ?? ""}`;
      const next = raw.startsWith("/auth") ? "/" : raw;
      throw redirect({ to: "/auth", search: { next } });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});