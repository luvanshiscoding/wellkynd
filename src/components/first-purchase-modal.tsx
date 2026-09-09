import { useEffect, useState } from "react";
import { X, Check, Copy } from "lucide-react";
import { recordMarketingConsent } from "@/lib/tracking.functions";
import { useMarketing } from "@/lib/marketing";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

export function FirstPurchaseModal() {
  const { promoOpen, closePromo, markPromoClaimed } = useMarketing();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (promoOpen) {
      setEmail("");
      setError(null);
      setCode(null);
      setCopied(false);
    }
  }, [promoOpen]);

  if (!promoOpen) return null;

  async function claim(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setError("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await recordMarketingConsent({ data: { email: value, source: "first_purchase_popup" } });
      markPromoClaimed();
      setCode(res.code ?? "FIRST10");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/50 px-4">
      <div className="relative w-full max-w-md rounded-3xl bg-card p-7 shadow-xl ring-1 ring-border/60">
        <button
          type="button"
          onClick={() => closePromo({ dismissForDays: true })}
          aria-label="Close"
          className="absolute right-4 top-4 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>

        {code ? (
          <div className="text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10">
              <Check className="size-6 text-primary" />
            </div>
            <h2 className="mt-4 text-xl font-medium">You're in — here's 10% off</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Use this code at checkout on your first order.
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(code);
                setCopied(true);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-dashed border-primary/50 bg-primary/5 px-5 py-3 text-lg font-semibold tracking-[0.2em] text-primary"
            >
              {code}
              <Copy className="size-4" />
            </button>
            {copied ? <p className="mt-2 text-xs text-muted-foreground">Copied</p> : null}
            <button
              type="button"
              onClick={() => closePromo()}
              className="mt-6 w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)]"
            >
              Continue shopping
            </button>
          </div>
        ) : (
          <form onSubmit={claim}>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">First order</p>
            <h2 className="mt-2 text-2xl font-medium tracking-tight">Get 10% off your first order</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter your email and we'll unlock your discount code straight away.
            </p>
            <label htmlFor="promo-email" className="sr-only">
              Email address
            </label>
            <input
              id="promo-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={254}
              className="mt-5 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/40"
            />
            {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="mt-4 w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
            >
              {busy ? "Claiming…" : "Claim My 10% Off"}
            </button>
            <button
              type="button"
              onClick={() => closePromo({ dismissForDays: true })}
              className="mt-3 w-full text-center text-xs text-muted-foreground underline underline-offset-2"
            >
              No thanks, continue
            </button>
            <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
              By signing up, you agree to receive promotional offers, cart reminders, and marketing
              emails from us. Unsubscribe at any time.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
