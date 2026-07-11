import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "My profile — Punita Tandon" },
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

type Address = {
  id?: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};

const EMPTY_ADDRESS: Address = {
  full_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "India",
};

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [address, setAddress] = useState<Address>(EMPTY_ADDRESS);
  const [newEmail, setNewEmail] = useState(user.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [status, setStatus] = useState<{ ok?: string; err?: string }>({});
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data: prof } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (prof) setProfile(prof as Profile);
      else setProfile({ id: user.id, full_name: null, avatar_url: null, phone: null });
      const { data: addr } = await supabase
        .from("addresses")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_default", true)
        .maybeSingle();
      if (addr) setAddress(addr as Address);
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
    });
    setSavingProfile(false);
    setStatus(error ? { err: error.message } : { ok: "Profile saved." });
  }

  async function sendPhoneOtp() {
    if (!address.phone) {
      setStatus({ err: "Enter a phone number first." });
      return;
    }
    setSendingOtp(true);
    setStatus({});
    const { error } = await supabase.auth.updateUser({ phone: address.phone });
    setSendingOtp(false);
    if (error) setStatus({ err: error.message });
    else {
      setOtpSent(true);
      setStatus({ ok: "OTP sent to your phone." });
    }
  }

  async function verifyPhoneOtp() {
    if (!otpCode) return;
    setVerifyingOtp(true);
    setStatus({});
    const { error } = await supabase.auth.verifyOtp({
      phone: address.phone,
      token: otpCode,
      type: "phone_change",
    });
    setVerifyingOtp(false);
    if (error) setStatus({ err: error.message });
    else {
      setPhoneVerified(true);
      setOtpSent(false);
      setOtpCode("");
      // persist phone to profile
      await supabase.from("profiles").update({ phone: address.phone }).eq("id", user.id);
      setStatus({ ok: "Phone verified." });
    }
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!phoneVerified && address.phone !== profile?.phone) {
      setStatus({ err: "Please verify your phone with OTP before saving." });
      return;
    }
    setSavingAddress(true);
    setStatus({});
    const payload = { ...address, user_id: user.id, is_default: true };
    const { error } = address.id
      ? await supabase.from("addresses").update(payload).eq("id", address.id)
      : await supabase.from("addresses").insert(payload).select("id").single().then((r) => {
          if (r.data?.id) setAddress((a) => ({ ...a, id: r.data.id }));
          return { error: r.error };
        });
    setSavingAddress(false);
    setStatus(error ? { err: error.message } : { ok: "Address saved." });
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
    // Re-authenticate with current password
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
          <p className="mt-2 text-sm text-muted-foreground">Manage your details, delivery address and sign-in.</p>
        </div>
        <Link to="/orders" className="rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
          My orders
        </Link>
      </div>

      {status.ok ? <p className="mb-6 rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary">{status.ok}</p> : null}
      {status.err ? <p className="mb-6 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{status.err}</p> : null}

      <Card title="Personal details" description="Your name, avatar, and a phone we can reach you on for deliveries.">
        {profile ? (
          <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" value={profile.full_name ?? ""} onChange={(v) => setProfile({ ...profile, full_name: v })} />
            <div className="sm:col-span-2">
              <button type="submit" disabled={savingProfile} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
                {savingProfile ? "Saving…" : "Save details"}
              </button>
            </div>
          </form>
        ) : <p className="text-sm text-muted-foreground">Loading…</p>}
      </Card>

      <Card title="Default shipping address" description="Used at checkout. You can edit it before every order.">
        <form onSubmit={saveAddress} className="grid gap-4 sm:grid-cols-2">
          <Field label="Recipient name" value={address.full_name} onChange={(v) => setAddress({ ...address, full_name: v })} required />
          <div>
            <Field
              label="Phone"
              type="tel"
              value={address.phone}
              onChange={(v) => {
                setAddress({ ...address, phone: v });
                setPhoneVerified(false);
                setOtpSent(false);
              }}
              required
            />
            {address.phone && !phoneVerified && address.phone !== profile?.phone ? (
              <div className="mt-2 space-y-2">
                {!otpSent ? (
                  <button
                    type="button"
                    onClick={sendPhoneOtp}
                    disabled={sendingOtp}
                    className="rounded-full border border-primary px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-60"
                  >
                    {sendingOtp ? "Sending…" : "Send OTP to verify"}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="Enter OTP"
                      className="w-32 rounded-full bg-background px-3 py-1.5 text-sm ring-1 ring-border focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      onClick={verifyPhoneOtp}
                      disabled={verifyingOtp}
                      className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60"
                    >
                      {verifyingOtp ? "Verifying…" : "Verify"}
                    </button>
                  </div>
                )}
              </div>
            ) : phoneVerified || address.phone === profile?.phone ? (
              <p className="mt-2 text-xs font-medium text-primary">✓ Phone verified</p>
            ) : null}
          </div>
          <div className="sm:col-span-2"><Field label="Address line 1" value={address.line1} onChange={(v) => setAddress({ ...address, line1: v })} required /></div>
          <div className="sm:col-span-2"><Field label="Address line 2 (optional)" value={address.line2 ?? ""} onChange={(v) => setAddress({ ...address, line2: v })} /></div>
          <Field label="City" value={address.city} onChange={(v) => setAddress({ ...address, city: v })} required />
          <Field label="State" value={address.state} onChange={(v) => setAddress({ ...address, state: v })} required />
          <Field label="Postal code" value={address.postal_code} onChange={(v) => setAddress({ ...address, postal_code: v })} required />
          <Field label="Country" value={address.country} onChange={(v) => setAddress({ ...address, country: v })} required />
          <div className="sm:col-span-2">
            <button type="submit" disabled={savingAddress} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-[var(--bark)] disabled:opacity-60">
              {savingAddress ? "Saving…" : "Save address"}
            </button>
          </div>
        </form>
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