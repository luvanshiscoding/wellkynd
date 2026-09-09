import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMarketing } from "@/lib/marketing";

export function CookieConsent() {
  const { cookieChoice, acceptCookies, declineCookies } = useMarketing();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  if (!mounted || cookieChoice !== null) return null;

  return (
    <div
      role="region"
      aria-label="Cookie choices"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-border/70 bg-card/95 px-4 py-4 backdrop-blur md:px-6"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-xs leading-relaxed text-foreground/85 md:text-sm">
          We use cookies to keep your cart working and, with your permission, to remember what you
          browse so we can send you relevant offers and reminders. Read our{" "}
          <Link to="/privacy" className="underline underline-offset-2">
            privacy policy
          </Link>
          .
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={declineCookies}
            className="rounded-full px-4 py-2 text-xs font-semibold text-foreground ring-1 ring-border transition-colors hover:bg-muted"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={acceptCookies}
            className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)]"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
