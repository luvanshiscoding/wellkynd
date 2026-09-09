import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  getReviewEligibility,
  listProductReviews,
  upsertReview,
} from "@/lib/reviews.functions";
import { cn } from "@/lib/utils";

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn("size-4", n <= Math.round(value) ? "fill-accent text-accent" : "text-border")}
        />
      ))}
    </span>
  );
}

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          onClick={() => onChange(n)}
          className="rounded p-0.5 transition-transform hover:scale-110"
        >
          <Star className={cn("size-7", n <= shown ? "fill-accent text-accent" : "text-border")} />
        </button>
      ))}
    </div>
  );
}

export function ProductReviews({ slug }: { slug: string }) {
  const queryClient = useQueryClient();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(Boolean(session)));
    return () => sub.subscription.unsubscribe();
  }, []);

  const reviewsQuery = useQuery({
    queryKey: ["reviews", slug],
    queryFn: () => listProductReviews({ data: { productSlug: slug } }),
    staleTime: 60_000,
  });

  const eligibility = useQuery({
    queryKey: ["review-eligibility", slug, signedIn],
    queryFn: async () => {
      if (!signedIn) return { canReview: false, existing: null };
      return getReviewEligibility({ data: { productSlug: slug } });
    },
    staleTime: 60_000,
  });

  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const existing = eligibility.data?.existing;
    if (existing) {
      setRating(existing.rating);
      setTitle(existing.title ?? "");
      setBody(existing.body ?? "");
    }
  }, [eligibility.data?.existing]);

  const submit = useMutation({
    mutationFn: () => upsertReview({ data: { productSlug: slug, rating, title, body } }),
    onSuccess: () => {
      setSaved(true);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["reviews", slug] });
      void queryClient.invalidateQueries({ queryKey: ["review-eligibility", slug] });
      setTimeout(() => setSaved(false), 2500);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Could not save your review."),
  });

  const data = reviewsQuery.data;
  const canReview = eligibility.data?.canReview === true;

  return (
    <section className="mt-20" id="reviews">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-medium tracking-tight">Customer reviews</h2>
        {data && data.count > 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Stars value={data.average} />
            <span className="font-semibold text-foreground">{data.average.toFixed(1)}</span>
            <span>
              ({data.count} review{data.count === 1 ? "" : "s"})
            </span>
          </p>
        ) : null}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div>
          {reviewsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading reviews…</p>
          ) : data && data.reviews.length > 0 ? (
            <ul className="divide-y divide-border/60">
              {data.reviews.map((r) => (
                <li key={r.id} className="py-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <Stars value={r.rating} />
                    <span className="text-sm font-medium">{r.author_name || "Verified buyer"}</span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-primary">
                      Verified purchase
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>
                  {r.title ? <p className="mt-2 text-sm font-semibold">{r.title}</p> : null}
                  {r.body ? <p className="mt-1 text-sm text-foreground/85">{r.body}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              No reviews yet. Reviews can only be left by customers who bought this product.
            </p>
          )}
        </div>

        <aside className="h-fit rounded-3xl bg-card p-6 ring-1 ring-border/60">
          {!signedIn ? (
            <p className="text-sm text-muted-foreground">
              Sign in with the account you ordered from to leave a review.
            </p>
          ) : !canReview ? (
            <p className="text-sm text-muted-foreground">
              Only verified buyers can review this product. Once your order is confirmed, you'll be
              able to rate it here.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rating < 1) {
                  setError("Please pick a star rating.");
                  return;
                }
                submit.mutate();
              }}
            >
              <h3 className="text-lg font-medium">
                {eligibility.data?.existing ? "Update your review" : "Write a review"}
              </h3>
              <div className="mt-3">
                <StarPicker value={rating} onChange={setRating} />
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="Headline (optional)"
                className="mt-4 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40"
              />
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={2000}
                rows={4}
                placeholder="What did you notice after using it?"
                className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40"
              />
              {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
              {saved ? <p className="mt-2 text-xs text-primary">Thanks — your review is live.</p> : null}
              <button
                type="submit"
                disabled={submit.isPending}
                className="mt-4 w-full rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
              >
                {submit.isPending ? "Saving…" : "Submit review"}
              </button>
            </form>
          )}
        </aside>
      </div>
    </section>
  );
}
