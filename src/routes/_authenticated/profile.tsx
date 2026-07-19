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
  const [newEmail, setNewEmail] = useState(user.email ?? "");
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

      <Card title="Change email" description="We'll send a confirmation link to the new address before it takes effect.">
        <form onSubmit={changeEmail} className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1">
            <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} required />
          </div>
          <button type="submit" disabled={savingEmail} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
            {savingEmail ? "Sending…" : "Update email"}
          </button>
        </form>
      </Card>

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
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-xs font-medium uppercase tracking-widest text-muted-foreground">{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        required={props.required}
        className="w-full rounded-full bg-background px-4 py-2.5 text-sm ring-1 ring-border transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}
