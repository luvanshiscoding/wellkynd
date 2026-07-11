import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { UserRound, LogOut, User, PackageOpen, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/use-session";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isCurrentUserAdmin } from "@/lib/admin.functions";

function initialsOf(name: string | null | undefined, email: string | null | undefined) {
  const src = (name && name.trim()) || (email && email.split("@")[0]) || "?";
  const parts = src.split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : src.slice(0, 2);
  return letters.toUpperCase();
}

export function UserMenu() {
  const { user, ready } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { data: adminData } = useQuery({
    queryKey: ["is-admin", user?.id ?? "anon"],
    queryFn: () => isCurrentUserAdmin(),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const isAdmin = Boolean(adminData?.admin);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (!ready) {
    return <span className="inline-block size-9 animate-pulse rounded-full bg-muted" aria-hidden />;
  }

  if (!user) {
    const current = typeof window !== "undefined" ? window.location.pathname + window.location.search : "/";
    return (
      <Link
        to="/auth"
        search={{ next: current }}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)]"
      >
        Sign in
      </Link>
    );
  }

  const meta = (user.user_metadata ?? {}) as { full_name?: string; name?: string; avatar_url?: string };
  const name = meta.full_name ?? meta.name ?? user.email ?? null;
  const avatar = meta.avatar_url;

  async function handleSignOut() {
    setOpen(false);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/", replace: true });
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Account menu"
        aria-expanded={open}
        className="inline-flex size-9 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-foreground ring-1 ring-border transition-colors hover:ring-primary/60"
      >
        {avatar && !avatarBroken ? (
          <img src={avatar} alt="" className="size-full object-cover" onError={() => setAvatarBroken(true)} />
        ) : (
          <span>{initialsOf(name, user.email)}</span>
        )}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl bg-background p-1 shadow-lg ring-1 ring-border">
          <div className="border-b border-border px-3 py-3 text-xs">
            <p className="truncate font-semibold text-foreground">{name}</p>
            <p className="mt-0.5 truncate text-muted-foreground">{user.email}</p>
          </div>
          <Link
            to="/profile"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground/85 transition-colors hover:bg-muted"
          >
            <User className="size-4" /> Profile
          </Link>
          <Link
            to="/orders"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground/85 transition-colors hover:bg-muted"
          >
            <PackageOpen className="size-4" /> My orders
          </Link>
          {isAdmin ? (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground/85 transition-colors hover:bg-muted"
            >
              <ShieldCheck className="size-4" /> Admin dashboard
            </Link>
          ) : null}
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-foreground/85 transition-colors hover:bg-muted"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

// UserRound reserved for future icon variants.
void UserRound;