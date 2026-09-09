import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { addToWishlist, listWishlist, removeFromWishlist } from "@/lib/wishlist.functions";
import { useMarketing } from "@/lib/marketing";
import { cn } from "@/lib/utils";
import { setPostAuthTarget } from "@/lib/post-auth";

export function useWishlistSlugs() {
  return useQuery({
    queryKey: ["wishlist"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return [] as string[];
      const res = await listWishlist();
      return res.items.map((i) => i.product_slug);
    },
    staleTime: 30_000,
  });
}

export function WishlistButton({
  slug,
  className,
  withLabel = false,
}: {
  slug: string;
  className?: string;
  withLabel?: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { track, guard } = useMarketing();
  const { data: slugs } = useWishlistSlugs();
  const saved = (slugs ?? []).includes(slug);

  const mutation = useMutation({
    mutationFn: async (next: boolean) => {
      if (next) await addToWishlist({ data: { productSlug: slug } });
      else await removeFromWishlist({ data: { productSlug: slug } });
      return next;
    },
    onSuccess: (next) => {
      if (next) track("add_to_wishlist", slug);
      void queryClient.invalidateQueries({ queryKey: ["wishlist"] });
    },
  });

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setPostAuthTarget(`/products/${slug}`);
      try {
        sessionStorage.setItem("pt.auth.next", `/products/${slug}`);
      } catch {}
      void navigate({ to: "/auth", search: { next: `/products/${slug}` } });
      return;
    }
    if (saved) {
      mutation.mutate(false);
      return;
    }
    guard(() => mutation.mutate(true));
  }

  return (
    <button
      type="button"
      onClick={(e) => void toggle(e)}
      aria-pressed={saved}
      aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
      title={saved ? "Remove from wishlist" : "Save to wishlist"}
      className={cn(
        "inline-flex items-center gap-2 rounded-full bg-background/85 p-2 text-foreground ring-1 ring-border transition-colors hover:bg-muted disabled:opacity-60",
        withLabel && "px-4 py-2.5 text-sm font-semibold",
        className,
      )}
      disabled={mutation.isPending}
    >
      <Heart className={cn("size-4", saved && "fill-destructive text-destructive")} />
      {withLabel ? <span>{saved ? "Saved" : "Save"}</span> : null}
    </button>
  );
}
