"use client";

import { ErrorLogList } from "@/components/error-log";
import { PastEditToggle } from "@/components/past-edit";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown, LogOut } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { AndroidDownload, VersionLabel } from "@/components/android-download";
import { DataTransfer } from "@/components/data-transfer";
import { SecuritySessions } from "@/components/security-sessions";
import { isCancelled, passkeySupported, registerPasskey } from "@/lib/passkey";
import { useTheme, type Theme } from "@/components/theme-provider";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import { Trash } from "@/components/trash";
import { getDateFormat, setDateFormat, type DateFormat, errorMessage } from "@notebook/shared";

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
    <main className="mx-auto max-w-2xl space-y-0 p-4 sm:p-6">
      <header className="pb-5">
        <h1 className="text-xl font-bold tracking-tight">Profile</h1>
        <p className="text-xs text-muted-foreground">{user.email}</p>
      </header>

      <Card title="Password">
        <PasswordForm />
      </Card>
      <Card title="Sign-in & devices">
        <Devices />
      </Card>
      <Card title="Security · signed-in devices">
        <SecuritySessions />
      </Card>
      <Card title="Error log">
        <ErrorLogList />
      </Card>
      <Card title="Edit past days">
        <PastEditToggle />
      </Card>
      <Card title="Recently deleted">
        <Trash />
      </Card>
      <Card title="Appearance">
        <ThemePicker />
        <DateFormatPicker />
      </Card>
      <Card title="Data · Word (.docx)">
        <DataTransfer userId={user.id} />
      </Card>

      <button
        type="button"
        onClick={() => void supabase.auth.signOut()}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-destructive/30 py-2.5 text-sm font-semibold text-destructive hover:bg-destructive/10"
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
      <AndroidDownload />
      <VersionLabel />
    </main>
  );
}

/** Mục thu gọn được: bấm tiêu đề để mở / đóng; chỉ dựng nội dung khi mở. */
function Card({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="border-t border-border">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-bold uppercase tracking-wider hover:text-primary"
      >
        {title}
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="ui-fade space-y-3 pb-5">{children}</div>}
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

interface Passkey {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
}

/** Passkey đã tạo (mỗi thiết bị / trình quản lý mật khẩu một cái) và đăng xuất các thiết bị khác. */
function Devices() {
  const [keys, setKeys] = useState<Passkey[] | null>(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    supabase
      .from("passkeys")
      .select("id, label, created_at, last_used_at")
      .order("created_at")
      .then(({ data, error }) => (error ? setError(error.message) : setKeys(data)));
  useEffect(() => {
    void load();
  }, []);

  const add = async () => {
    setError("");
    setOk("");
    setBusy(true);
    try {
      await registerPasskey();
      setOk("Passkey created.");
      await load();
    } catch (e) {
      if (!isCancelled(e)) setError(errorMessage(e));
    }
    setBusy(false);
  };

  const remove = async (k: Passkey) => {
    if (!confirm(`Remove passkey "${k.label || "Passkey"}"? That device will need another way to sign in.`)) return;
    const { error } = await supabase.from("passkeys").delete().eq("id", k.id);
    if (error) setError(error.message);
    else await load();
  };

  const signOutOthers = async () => {
    if (!confirm("Sign out every other device? They will need a passkey or approval to sign in again.")) return;
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (error) setError(error.message);
    else setOk("Other devices signed out.");
  };

  const day = (d: string) => new Date(d).toLocaleDateString("en-GB");
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Sign in with a passkey (fingerprint, face, Windows Hello) or approve a new device from one that is signed in. After 5 minutes
        away, the app locks.
      </p>
      {keys?.length === 0 && <p className="text-sm text-muted-foreground">No passkeys yet.</p>}
      <ul className="divide-y divide-border">
        {keys?.map((k) => (
          <li key={k.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1">
              <span className="font-semibold">{k.label || "Passkey"}</span>
              <span className="ml-2 text-xs text-muted-foreground">
                added {day(k.created_at)}
                {k.last_used_at && ` · last used ${day(k.last_used_at)}`}
              </span>
            </span>
            <button type="button" onClick={() => void remove(k)} className="text-xs font-semibold text-destructive hover:underline">
              Remove
            </button>
          </li>
        ))}
      </ul>
      <Message error={error} ok={ok} />
      <div className="flex flex-wrap gap-2">
        {passkeySupported() && (
          <button type="button" onClick={() => void add()} disabled={busy} className={buttonClass}>
            {busy ? "Waiting…" : "Add passkey on this device"}
          </button>
        )}
        <button type="button" onClick={() => void signOutOthers()} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-muted">
          Sign out other devices
        </button>
      </div>
    </div>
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

function DateFormatPicker() {
  const [f, setF] = useState<DateFormat>(getDateFormat);
  const pick = (v: DateFormat) => {
    localStorage.setItem("date-format", v);
    setDateFormat(v);
    setF(v);
    window.location.reload(); // vẽ lại mọi ngày trên trang
  };
  return (
    <div className="mt-4 space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date format</p>
      <div className="grid grid-cols-2 gap-2">
        {(["dmy", "ymd"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => v !== f && pick(v)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${f === v ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
          >
            {v === "dmy" ? "DD/MM/YYYY" : "YYYY/MM/DD"}
          </button>
        ))}
      </div>
    </div>
  );
}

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
