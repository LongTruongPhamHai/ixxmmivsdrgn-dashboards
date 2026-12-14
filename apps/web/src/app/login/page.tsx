"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Fingerprint, MonitorSmartphone } from "lucide-react";
import {
  markFreshSignIn,
  pollPairing,
  rememberEmail,
  rememberedEmail,
  startPairing,
  type PairTicket,
} from "@notebook/shared";
import { AndroidDownload } from "@/components/android-download";
import { deviceLabel, hasPasskeyHere, isCancelled, passkeySignIn, passkeySupported } from "@/lib/passkey";
import { supabase } from "@/lib/supabase";

// Đăng nhập không mật khẩu (tài khoản duy nhất, không có đăng ký):
//  1. Passkey: chạm vân tay / Windows Hello.
//  2. Duyệt từ thiết bị đang dùng: so mã emoji rồi bấm Approve ở đó.
//  3. Khôi phục bằng email + mật khẩu (ẩn sau link nhỏ).
type Mode = "choose" | "pair" | "password" | "forgot";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("choose");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [canPasskey, setCanPasskey] = useState(false);
  // Trình duyệt đã có passkey: nút passkey là nút chính; chưa có: duyệt từ thiết bị khác là nút chính
  const [passkeyFirst, setPasskeyFirst] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanPasskey(passkeySupported());
    setPasskeyFirst(hasPasskeyHere());
  }, []);
  const primary = "bg-primary text-primary-foreground font-bold hover:bg-primary/90";
  const secondary = "border border-border font-semibold hover:bg-muted";

  const done = () => router.replace("/");
  const go = (m: Mode) => {
    setError("");
    setMode(m);
  };

  const withPasskey = async () => {
    setError("");
    setBusy(true);
    try {
      await passkeySignIn();
      done();
    } catch (e) {
      if (!isCancelled(e)) setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="ui-pop w-full max-w-sm space-y-6 rounded-2xl border border-border bg-card p-8 shadow-xl">
        <div className="flex flex-col items-center space-y-3 text-center">
          <img src="/logo.png" alt="" className="h-14 w-14 rounded-2xl shadow-md ring-1 ring-border" />
          <h1 className="text-xl font-bold tracking-tight">Ixxmmivsdrgn Dashboards</h1>
        </div>

        {error && <p className="rounded-lg bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">{error}</p>}

        {mode === "choose" && (
          <div className="flex flex-col gap-3">
            {canPasskey && (
              <button
                type="button"
                onClick={() => void withPasskey()}
                disabled={busy}
                className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm disabled:opacity-50 ${passkeyFirst ? primary : secondary}`}
              >
                <Fingerprint className="h-5 w-5" /> {busy ? "Waiting…" : "Sign in with passkey"}
              </button>
            )}
            <button
              type="button"
              onClick={() => go("pair")}
              className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm ${passkeyFirst ? secondary : primary} ${passkeyFirst ? "" : "-order-1"}`}
            >
              <MonitorSmartphone className="h-5 w-5" /> Approve from another device
            </button>
            <button type="button" onClick={() => go("password")} className="w-full pt-1 text-center text-xs font-semibold text-muted-foreground hover:underline">
              Recover with password
            </button>
            <AndroidDownload compact />
          </div>
        )}

        {mode === "pair" && <Pairing onDone={done} onBack={() => go("choose")} />}
        {(mode === "password" || mode === "forgot") && (
          <PasswordForm forgot={mode === "forgot"} onDone={done} onMode={go} onError={setError} />
        )}
      </div>
    </div>
  );
}

function Pairing({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [ticket, setTicket] = useState<PairTicket | null>(null);
  const [status, setStatus] = useState("Starting…");
  const [error, setError] = useState("");
  const started = useRef(false);

  const start = async () => {
    setError("");
    setTicket(null);
    try {
      const t = await startPairing(supabase, deviceLabel());
      setTicket(t);
      setStatus("Waiting for approval…");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, []);

  useEffect(() => {
    if (!ticket) return;
    let alive = true;
    const t = window.setInterval(async () => {
      try {
        const s = await pollPairing(supabase, ticket);
        if (!alive) return;
        if (s === "approved") return onDone();
        if (s === "denied") setStatus("Denied on the other device.");
        if (s === "expired" || s === "used") setStatus("This request expired.");
        if (s !== "pending") window.clearInterval(t);
      } catch (e) {
        setError((e as Error).message);
        window.clearInterval(t);
      }
    }, 2000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [ticket, onDone]);

  const waiting = status === "Waiting for approval…";
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-muted-foreground">
        Open the app on a device where you are signed in. A request will pop up — check that it shows these emoji, then approve.
      </p>
      {ticket ? <p className="text-5xl tracking-widest">{ticket.code}</p> : !error && <p className="py-4 text-sm">…</p>}
      <p className="text-xs font-semibold text-muted-foreground">{status}</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex justify-center gap-4 text-xs font-semibold">
        {!waiting && (
          <button type="button" onClick={() => void start()} className="text-primary hover:underline">
            Try again
          </button>
        )}
        <button type="button" onClick={onBack} className="text-muted-foreground hover:underline">
          ← Back
        </button>
      </div>
    </div>
  );
}

function PasswordForm({
  forgot,
  onDone,
  onMode,
  onError,
}: {
  forgot: boolean;
  onDone: () => void;
  onMode: (m: Mode) => void;
  onError: (m: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setEmail(rememberedEmail()), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    onError("");
    setBusy(true);
    if (forgot) {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
      setBusy(false);
      if (error) onError(error.message);
      else setNotice("Email sent. Open the link in it to set a new password.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return onError(error.message);
    rememberEmail(email.trim());
    markFreshSignIn();
    onDone();
  };

  const input = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm";
  return (
    <form onSubmit={submit} className="space-y-3">
      {notice && <p className="rounded-lg bg-primary/10 px-4 py-3 text-xs font-semibold text-primary">{notice}</p>}
      <input type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required className={input} />
      {!forgot && (
        <input
          type="password"
          autoFocus={!!email}
          autoComplete="current-password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className={input}
        />
      )}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50">
        {busy ? "…" : forgot ? "Send reset link" : "Sign in"}
      </button>
      <div className="flex justify-between text-xs font-semibold text-muted-foreground">
        <button type="button" onClick={() => onMode("choose")} className="hover:underline">
          ← Back
        </button>
        <button type="button" onClick={() => onMode(forgot ? "password" : "forgot")} className="hover:underline">
          {forgot ? "Sign in" : "Forgot password?"}
        </button>
      </div>
    </form>
  );
}
