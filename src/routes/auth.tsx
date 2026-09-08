import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { markCartForAuthMerge } from "@/lib/cart";
import { verifyEmailDeliverable } from "@/lib/email-verify.functions";

const searchSchema = z.object({
  next: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Sign in — Wellkynd" },
      { name: "description", content: "Sign in or create an account to save your cart, addresses and orders at Wellkynd." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AuthPage,
});

function safeNext(next: string | undefined): string {
  if (!next) return "/";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  // Never redirect back to the sign-in page itself (this is what produced the
  // long /auth?next=%2Fauth?next=... chains). Unwrap one nested target if the
  // link carries one, otherwise fall back to the homepage.
  if (next.startsWith("/auth")) {
    const nested = new URLSearchParams(next.split("?")[1] ?? "").get("next");
    if (nested && nested.startsWith("/") && !nested.startsWith("//") && !nested.startsWith("/auth")) {
      return nested;
    }
    return "/";
  }
  // Never bounce a successful sign-in into the admin bootstrap page — regular
  // customers should land on the site, and existing admins reach it from the menu.
  if (next === "/admin/bootstrap" || next.startsWith("/admin/bootstrap")) return "/";
  return next;
}

const PASSWORD_RULES = [
  { key: "length", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { key: "upper", label: "One uppercase letter (A–Z)", test: (p: string) => /[A-Z]/.test(p) },
  { key: "lower", label: "One lowercase letter (a–z)", test: (p: string) => /[a-z]/.test(p) },
  { key: "number", label: "One number (0–9)", test: (p: string) => /[0-9]/.test(p) },
  { key: "symbol", label: "One symbol (!@#$…)", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

function validatePassword(p: string): string | null {
  const failed = PASSWORD_RULES.find((r) => !r.test(p));
  return failed ? `Password must include: ${failed.label.toLowerCase()}.` : null;
}

// Trusted email domains allowed for creating a new account. Sign-in with an
// existing account is not restricted — only account creation is gated so we
// avoid disposable / typo domains during sign-up.
const TRUSTED_EMAIL_DOMAINS = new Set<string>([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "zoho.com",
  "zohomail.in",
  "rediffmail.com",
  "aol.com",
  "gmx.com",
  "fastmail.com",
  "duck.com",
]);

function isTrustedEmailDomain(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return TRUSTED_EMAIL_DOMAINS.has(domain);
}

function AuthPage() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const [signup, setSignup] = useState(false);
  const [step, setStep] = useState<"email" | "password" | "otp">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState<number | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!otpSent) return;
    tickRef.current = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = null;
    };
  }, [otpSent]);

  const resendSecondsLeft = useMemo(
    () => (resendAt ? Math.max(0, Math.ceil((resendAt - now) / 1000)) : 0),
    [resendAt, now],
  );
  const expirySecondsLeft = useMemo(
    () => (expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0),
    [expiresAt, now],
  );
  const expired = otpSent && expiresAt !== null && expirySecondsLeft === 0;

  function fmtMMSS(total: number) {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  const target = safeNext(next);

  // Navigate to the post-auth destination, with a hard-redirect fallback in
  // case the router navigation is swallowed (e.g. a guard bounce mid-flight).
  const goTarget = useCallback(() => {
    try {
      sessionStorage.setItem("pt.auth.next", target);
    } catch {}
    void navigate({ to: target, replace: true });
    setTimeout(() => {
      if (window.location.pathname === "/auth") {
        try {
          sessionStorage.removeItem("pt.auth.next");
        } catch {}
        window.location.replace(target);
      } else {
        try {
          sessionStorage.removeItem("pt.auth.next");
        } catch {}
      }
    }, 500);
  }, [navigate, target]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) goTarget();
    });
    // When the Google OAuth popup completes, supabase-js broadcasts SIGNED_IN
    // to this tab via its BroadcastChannel — navigate as soon as we see it.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        goTarget();
      }
    });
    // Safari (and the editor preview iframe) can give the OAuth popup a
    // separate storage partition, so the session never reaches this tab.
    // The popup posts its tokens back here; adopt them directly.
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const d = ev.data as { type?: string; access_token?: string; refresh_token?: string } | null;
      if (!d || d.type !== "wk-oauth-session" || !d.access_token || !d.refresh_token) return;
      void supabase.auth
        .setSession({ access_token: d.access_token, refresh_token: d.refresh_token })
        .then(({ data }) => {
          if (data.session) goTarget();
        });
    };
    window.addEventListener("message", onMessage);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("message", onMessage);
    };
  }, [goTarget]);


  function maskEmail(e: string) {
    const [local, domain] = e.split("@");
    if (!domain) return e;
    const head = local.slice(0, 1);
    return `${head}${"*".repeat(Math.max(1, local.length - 1))}@${domain}`;
  }

  async function handleContinueEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }
    // Extra validation for gmail.com addresses — catches common typos like
    // gmial.com / gmai.com / gnail.com and empty local parts.
    const [local, domain] = trimmed.toLowerCase().split("@");
    const gmailLookalikes = ["gmial.com", "gmai.com", "gnail.com", "gmail.co", "gmail.cm", "gmaill.com", "gmail.con"];
    if (gmailLookalikes.includes(domain)) {
      setError(`Did you mean ${local}@gmail.com? Please check your email address.`);
      return;
    }
    if (domain === "gmail.com") {
      // Gmail ignores dots and is case-insensitive; local part must be 6-30 chars
      // of letters, digits, dots, and cannot start/end with a dot.
      const bare = local.replace(/\./g, "");
      const validGmailLocal = /^[a-z0-9](?:[a-z0-9.]{4,28}[a-z0-9])$/.test(local) && bare.length >= 6 && bare.length <= 30;
      if (!validGmailLocal) {
        setError("That doesn't look like a valid Gmail address. Please check and try again.");
        return;
      }
    }
    setEmail(trimmed);
    // In sign-up mode we go straight to the password/details step. In sign-in
    // mode, check whether an account exists first — if not, flip to sign-up
    // so the user isn't stuck typing a password for a non-existent account.
    if (signup) {
      if (!isTrustedEmailDomain(trimmed)) {
        setError("Please use an email from a trusted provider (Gmail, Outlook, Yahoo, iCloud, Proton, Zoho, etc.).");
        return;
      }
      setLoading(true);
      try {
        const v = await verifyEmailDeliverable({ data: { email: trimmed } });
        if (!v.deliverable) {
          setError("That email address doesn't appear to exist. Please double-check and try again.");
          return;
        }
        setStep("password");
      } finally {
        setLoading(false);
      }
      return;
    }
    // We deliberately do NOT tell the browser whether an account exists for
    // this email — that would let anyone enumerate our customers. Continue to
    // the password step either way; sign-in failures stay generic.
    setStep("password");
  }

  function resetToEmail() {
    setStep("email");
    setPassword("");
    setOtp("");
    setOtpSent(false);
    setResendAt(null);
    setExpiresAt(null);
    setMessage(null);
    setError(null);
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      if (signup) {
        if (!isTrustedEmailDomain(email)) {
          setError("Please use an email from a trusted provider (Gmail, Outlook, Yahoo, iCloud, Proton, Zoho, etc.).");
          setLoading(false);
          return;
        }
        const pwErr = validatePassword(password);
        if (pwErr) {
          setError(pwErr);
          setLoading(false);
          return;
        }
        markCartForAuthMerge();
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
            data: { full_name: displayName.trim() || email.split("@")[0] },
          },
        });
        if (error) throw error;
        if (data.session) {
          // Email confirmation disabled — user is already signed in, continue.
          goTarget();
          return;
        }
        setMessage("Check your inbox to confirm your email, then sign in.");
      } else {
        markCartForAuthMerge();
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          const msg = error.message.toLowerCase();
          if (msg.includes("invalid login") || msg.includes("invalid credentials") || msg.includes("user not found")) {
            setError("No account found for this email, or the password is wrong. Redirecting you to create an account…");
            setTimeout(() => {
              setSignup(true);
              setError(null);
              setMessage("No account yet — fill in your details to create one.");
            }, 1500);
            return;
          }
          throw error;
        }
        goTarget();
      }
    } catch (err) {
      console.error("[auth] signup/signin failed:", err);
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : err && typeof err === "object"
              ? (err as { message?: string; error?: string; error_description?: string }).message
                ?? (err as { error_description?: string }).error_description
                ?? (err as { error?: string }).error
                ?? JSON.stringify(err)
              : "Something went wrong.";
      setError(msg || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp() {
    setError(null);
    setMessage(null);
    if (!email) {
      setError("Enter your email above first, then request a code.");
      return;
    }
    if (resendAt && Date.now() < resendAt) return;
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
        },
      });
      if (error) throw error;
      setOtpSent(true);
      setStep("otp");
      setOtp("");
      const nowMs = Date.now();
      setResendAt(nowMs + 60_000); // 60s cooldown
      setExpiresAt(nowMs + 5 * 60_000); // 5 min expiry
      setNow(nowMs);
      setMessage(`We sent a code to ${maskEmail(email)}. It expires in 5 minutes.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (expired) {
      setError("This code has expired. Please request a new one.");
      return;
    }
    setLoading(true);
    try {
      markCartForAuthMerge();
      const { error } = await supabase.auth.verifyOtp({ email, token: otp, type: "email" });
      if (error) throw error;
      goTarget();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    try {
      sessionStorage.setItem("pt.auth.next", target);
    } catch {}
    markCartForAuthMerge();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
      },
    });
    if (error) {
      setError(error instanceof Error ? error.message : "Could not start Google sign in.");
      return;
    }
    if (data?.url) {
      // Google's OAuth page blocks being loaded inside an iframe (the app
      // preview). Open it in a popup window; supabase-js on this same origin
      // will pick up the session from localStorage via onAuthStateChange and
      // this tab will navigate to `target` automatically.
      const w = 480;
      const h = 640;
      const left = window.screenX + Math.max(0, (window.outerWidth - w) / 2);
      const top = window.screenY + Math.max(0, (window.outerHeight - h) / 2);
      const popup = window.open(
        data.url,
        "pt-google-oauth",
        `width=${w},height=${h},left=${left},top=${top},noopener=no,noreferrer=no`,
      );
      if (!popup) {
        // Popup blocked — fall back to top-level navigation.
        try {
          if (window.top && window.top !== window.self) {
            window.top.location.href = data.url;
            return;
          }
        } catch {}
        window.location.href = data.url;
      }
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-6 py-16">
      <p className="text-[10px] uppercase tracking-widest text-accent">
        {signup ? "Create account" : "Sign in"}
      </p>
      <h1 className="mt-2 text-3xl font-medium tracking-tight">
        {signup ? "Create your account" : "Welcome back"}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {signup
          ? "Save your cart, addresses and orders across devices."
          : "Sign in to pick up your cart, addresses and orders."}
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        {signup ? "Already have an account?" : "New to Wellkynd?"}{" "}
        <button
          type="button"
          onClick={() => { setSignup((s) => !s); resetToEmail(); }}
          className="font-semibold text-foreground underline underline-offset-2 hover:text-primary"
        >
          {signup ? "Sign in instead" : "Create an account"}
        </button>
      </p>

      <button
        type="button"
        onClick={handleGoogle}
        className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-semibold text-background transition-opacity hover:opacity-90"
      >
        <GoogleIcon /> Continue with Google
      </button>

      <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or email <span className="h-px flex-1 bg-border" />
      </div>

      {step === "email" ? (
        <form onSubmit={handleContinueEmail} className="space-y-4">
          <Field label="Email" type="email" value={email} onChange={setEmail} required autoComplete="email" />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            Continue
          </button>
        </form>
      ) : step === "password" ? (
        <form onSubmit={handlePassword} className="space-y-4">
          <IdentityBar email={email} onChange={resetToEmail} />
          {signup ? (
            <Field
              label="Display name"
              type="text"
              value={displayName}
              onChange={setDisplayName}
              required
              autoComplete="name"
            />
          ) : null}
          <Field
            label="Password"
            type="password"
            value={password}
            onChange={setPassword}
            required
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={8}
          />
          {signup ? <PasswordChecklist password={password} /> : null}
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            {loading ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
          {!signup ? (
            <button
              type="button"
              onClick={handleSendOtp}
              disabled={loading}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
            >
              Email me a code instead
            </button>
          ) : null}
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <IdentityBar email={email} onChange={resetToEmail} />
          <p className="text-center text-xs text-muted-foreground">
            We sent a 6-digit code to <span className="font-semibold text-foreground">{email}</span>
          </p>
          <Field label="Code" type="text" value={otp} onChange={setOtp} required inputMode="numeric" maxLength={6} disabled={expired} />
          <p className="text-center text-xs text-muted-foreground">
            {expired
              ? "Code expired. Request a new one below."
              : `Code expires in ${fmtMMSS(expirySecondsLeft)}`}
          </p>
          <button
            type="submit"
            disabled={loading || expired}
            className="inline-flex w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[var(--bark)] disabled:opacity-60"
          >
            {loading ? "Please wait…" : "Verify & sign in"}
          </button>
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={loading || resendSecondsLeft > 0}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground disabled:opacity-60"
          >
            {resendSecondsLeft > 0 ? `Resend code in ${resendSecondsLeft}s` : "Resend code"}
          </button>
          <button
            type="button"
            onClick={() => { setStep("password"); setOtp(""); setMessage(null); setError(null); setResendAt(null); setExpiresAt(null); setOtpSent(false); }}
            className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
          >
            Use password instead
          </button>
        </form>
      )}

      {message ? <p className="mt-4 rounded-lg bg-primary/10 px-3 py-2 text-xs text-primary">{message}</p> : null}
      {error ? <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p> : null}

      <p className="mt-8 text-center text-xs text-muted-foreground">
        By continuing you agree to our <Link to="/terms" className="underline hover:text-foreground">Terms</Link> &
        {" "}<Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>.
      </p>
    </div>
  );
}

function IdentityBar({ email, onChange }: { email: string; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between rounded-full bg-muted px-4 py-2 text-xs">
      <span className="truncate text-foreground">{email}</span>
      <button type="button" onClick={onChange} className="ml-2 shrink-0 font-semibold text-primary hover:underline">
        Change
      </button>
    </div>
  );
}

function Field(props: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
  inputMode?: "numeric" | "text" | "email";
  disabled?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        autoComplete={props.autoComplete}
        minLength={props.minLength}
        maxLength={props.maxLength}
        inputMode={props.inputMode}
        disabled={props.disabled}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
      />
    </label>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C33.9 5.3 29.2 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21 21-9.4 21-21c0-1.2-.1-2.3-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.1 18.9 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C33.9 5.3 29.2 3 24 3 16.2 3 9.5 7.4 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 45c5.1 0 9.7-1.9 13.2-5.1l-6.1-5C29.1 36.5 26.7 37.5 24 37.5c-5.2 0-9.6-3.1-11.3-7.5l-6.5 5C9.4 41.5 16.1 45 24 45z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.2 5.9l6.1 5c-.4.4 6.6-4.9 6.6-14.9 0-1.2-.1-2.3-.4-3.5z"/>
    </svg>
  );
}

function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="space-y-1 rounded-xl bg-muted/60 px-4 py-3 text-xs">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password);
        return (
          <li key={r.key} className={ok ? "text-primary" : "text-muted-foreground"}>
            <span aria-hidden className="mr-2">{ok ? "✓" : "○"}</span>
            {r.label}
          </li>
        );
      })}
    </ul>
  );
}
