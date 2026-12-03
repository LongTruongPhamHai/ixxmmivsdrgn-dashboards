"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { PIN_LENGTH, checkPin, isValidPin, pinExpiresAt, setPin } from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { AndroidDownload, VersionLabel } from "@/components/android-download";
import { DataTransfer } from "@/components/data-transfer";
import { sha256 } from "@/components/pin-gate";
import { useTheme, type Theme } from "@/components/theme-provider";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";

export default function ProfilePage() {
  return (
    <AppShell>
      <Profile />
    </AppShell>
  );
}

function Profile() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Profile</h1>
        <p className="text-xs text-muted-foreground">{user.email}</p>
      </header>

      <Card title="Password">
        <PasswordForm />
      </Card>
      <Card title="PIN">
        <PinForm uid={user.id} />
      </Card>
      <Card title="Appearance">
        <ThemePicker />
      </Card>
      <Card title="Data · Word (.docx)">
        <DataTransfer userId={user.id} />
      </Card>

      <button
        type="button"
        onClick={() => void supabase.auth.signOut()}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/10"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
      <AndroidDownload />
      <VersionLabel />
    </main>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const inputClass =
  "w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20";
const buttonClass =
  "rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/95 disabled:opacity-50";

function Message({ error, ok }: { error: string; ok: string }) {
  if (error) return <p className="text-xs font-semibold text-destructive">{error}</p>;
  if (ok) return <p className="text-xs font-semibold text-primary">{ok}</p>;
  return null;
}

function PasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setOk("");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    setPassword("");
    setConfirm("");
    setOk("Password changed.");
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <input
        type="password"
        autoComplete="new-password"
        placeholder="New password"
        aria-label="New password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={inputClass}
      />
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Confirm new password"
        aria-label="Confirm new password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        className={inputClass}
      />
      <Message error={error} ok={ok} />
      <button type="submit" disabled={busy} className={buttonClass}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

function formatLeft(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function PinForm({ uid }: { uid: string }) {
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const expires = pinExpiresAt(uid);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setOk("");
    if (!isValidPin(newPin)) return setError(`New PIN must be ${PIN_LENGTH} digits.`);
    setBusy(true);
    const r = await checkPin(supabase, uid, oldPin, sha256);
    if (r.result === "too-many") {
      await supabase.auth.signOut();
      return;
    }
    if (r.result === "wrong") {
      setBusy(false);
      return setError(`Current PIN is wrong. ${r.left} tries left.`);
    }
    try {
      await setPin(supabase, uid, newPin, sha256);
    } catch (e) {
      setBusy(false);
      return setError((e as Error).message);
    }
    setBusy(false);
    setOldPin("");
    setNewPin("");
    setOk("PIN changed.");
  };

  const pinInput = (label: string, value: string, set: (v: string) => void) => (
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={PIN_LENGTH}
      placeholder={label}
      aria-label={label}
      value={value}
      onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH))}
      className={`${inputClass} tracking-[0.4em]`}
    />
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {expires && expires > now
          ? `${formatLeft(expires - now)} left before you must sign in with your password again.`
          : "PIN session has expired."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {pinInput("Current PIN", oldPin, setOldPin)}
        {pinInput("New PIN", newPin, setNewPin)}
      </div>
      <Message error={error} ok={ok} />
      <button type="submit" disabled={busy} className={buttonClass}>
        {busy ? "Saving…" : "Change PIN"}
      </button>
    </form>
  );
}

const themes: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "dark-blue", label: "Dark · blue" },
  { value: "dark-emerald", label: "Dark · emerald" },
  { value: "dark-purple", label: "Dark · purple" },
];

function ThemePicker() {
  const { theme, setTheme, mounted } = useTheme();
  if (!mounted) return null;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {themes.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => setTheme(t.value)}
          className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
            theme === t.value
              ? "border-primary bg-primary/10 text-primary"
              : "border-border hover:bg-muted"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
