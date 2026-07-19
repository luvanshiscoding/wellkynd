import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AddressBook } from "@/components/address-book";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My profile — Wellkynd" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfilePage,
});

type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
};

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const isGoogleUser = (user.app_metadata?.providers ?? [user.app_metadata?.provider]).includes("google");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [status, setStatus] = useState<{ ok?: string; err?: string }>({});

  useEffect(() => {
    void (async () => {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (prof) setProfile(prof as Profile);
      else setProfile({ id: user.id, full_name: null, avatar_url: null, phone: null });
    })();
  }, [user.id]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setStatus({});
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: profile.full_name,
      phone: profile.phone,
    });
    setSavingProfile(false);
    setStatus(error ? { err: error.message } : { ok: "Profile saved." });
  }

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    setSavingEmail(true);
    setStatus({});
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    setSavingEmail(false);
    setStatus(error ? { err: error.message } : { ok: "Confirmation link sent to your new email." });
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      setStatus({ err: "Enter your current password." });
      return;
    }
    if (newPassword.length < 8) {
      setStatus({ err: "Password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ err: "New passwords do not match." });
      return;
    }
    setSavingPassword(true);
    setStatus({});
    const { error: reauthErr } = await supabase.auth.signInWithPassword({
      email: user.email ?? "",
      password: currentPassword,
    });
    if (reauthErr) {
      setSavingPassword(false);
      setStatus({ err: "Current password is incorrect." });
      return;
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);
    if (error) setStatus({ err: error.message });
    else {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatus({ ok: "Password updated." });
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="mb-10 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight md:text-4xl">My profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">Manage your details, delivery addresses and sign-in.</p>
        </div>
        <Link to="/orders" className="rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
          My orders
        </Link>
      </div>

      {status.ok ? <p className="mb-6 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{status.ok}</p> : null}
      {status.err ? <p className="mb-6 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{status.err}</p> : null}

      <Card title="Personal details" description="Your name and phone shown across your account.">
        {profile ? (
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" value={profile.full_name ?? ""} onChange={(v) => setProfile({ ...profile, full_name: v })} />
            <Field label="Phone" type="tel" value={profile.phone ?? ""} onChange={(v) => setProfile({ ...profile, phone: v })} />
            <div className="sm:col-span-2">
              <button type="submit" disabled={savingProfile} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
                {savingProfile ? "Saving…" : "Save details"}
              </button>
            </div>
          </form>
        ) : <p className="text-sm text-muted-foreground">Loading…</p>}
      </Card>

      <Card title="Address book" description="Save multiple delivery addresses. The default one is pre-selected at checkout.">
        <AddressBook
          userId={user.id}
          defaults={{ full_name: profile?.full_name ?? "", phone: profile?.phone ?? "" }}
        />
      </Card>

      <Card title="Change email" description={isGoogleUser ? "Your email is managed by Google." : `Current email: ${user.email}. We'll send a confirmation link to the new address before it takes effect.`}>
        {isGoogleUser ? (
          <div className="flex items-center gap-2 rounded-full bg-muted px-4 py-2.5 text-sm text-muted-foreground">
            <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.75h3.57c2.08-1.92 3.28-4.74 3.28-8.07z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.68l-3.57-2.75c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.1A6.98 6.98 0 0 1 5.47 12c0-.73.13-1.44.36-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.93l3.66-2.83z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.46 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/></svg>
            Signed in with Google
          </div>
        ) : (
          <form onSubmit={changeEmail} className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} required placeholder="Enter new email" />
            </div>
            <button type="submit" disabled={savingEmail} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
              {savingEmail ? "Sending…" : "Update email"}
            </button>
          </form>
        )}
      </Card>

      {!isGoogleUser ? (
        <Card title="Change password" description="Use at least 8 characters. You'll stay signed in on this device.">
          <form onSubmit={changePassword} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Current password" type="password" value={currentPassword} onChange={setCurrentPassword} required />
            </div>
            <Field label="New password" type="password" value={newPassword} onChange={setNewPassword} required />
            <Field label="Confirm new password" type="password" value={confirmPassword} onChange={setConfirmPassword} required />
            <div className="sm:col-span-2">
              <button type="submit" disabled={savingPassword} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
                {savingPassword ? "Saving…" : "Update password"}
              </button>
            </div>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="mb-8 rounded-3xl bg-card p-6 ring-1 ring-border/60 md:p-8">
      <h2 className="text-lg font-medium tracking-tight">{title}</h2>
      {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}
