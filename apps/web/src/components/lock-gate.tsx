"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Fingerprint, KeyRound, ShieldCheck, X } from "lucide-react";
import {
  RELOCK_AFTER_MS,
  answerPairing,
  isFreshSignIn,
  markFreshSignIn,
  pendingPairings,
  rememberEmail,
  type PairRequest,
} from "@notebook/shared";
import { useAuth } from "@/lib/auth-context";
import { hasPasskeyHere, isCancelled, passkeySignIn, passkeySupported, registerPasskey } from "@/lib/passkey";
import { supabase } from "@/lib/supabase";

// Khoá màn hình trên máy đã đăng nhập: rời quá 5 phút thì mở lại bằng passkey (hoặc mật khẩu).
// Khi đang mở: hiện yêu cầu đăng nhập từ thiết bị mới để duyệt, và gợi ý tạo passkey.

const OPEN_PATHS = ["/login", "/reset-password"];
const seenKey = "lock-seen";
const touch = () => localStorage.setItem(seenKey, String(Date.now()));
const recentlySeen = () => Date.now() - Number(localStorage.getItem(seenKey)) < RELOCK_AFTER_MS;

export function LockGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const skip = OPEN_PATHS.includes(pathname);
  const [locked, setLocked] = useState<boolean | null>(null);

  useEffect(() => {
    if (loading) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLocked(!!user && !skip && !recentlySeen() && !isFreshSignIn());
  }, [user, loading, skip]);

  const away = useCallback(() => setLocked(true), []);
  const unlock = useCallback(() => {
    touch();
    setLocked(false);
  }, []);

  if (skip || !user) return <>{children}</>;
  if (locked === null) return null;
  if (locked) return <LockScreen email={user.email ?? ""} onUnlock={unlock} />;
  return (
    <Seen onAway={away}>
      {children}
      <SetupPasskeyHint />
      <PairApprovals />
    </Seen>
  );
}

/** Đang mở khoá: ghi lại lúc còn dùng; quay lại sau hơn 5 phút thì khoá. */
function Seen({ onAway, children }: { onAway: () => void; children: ReactNode }) {
  useEffect(() => {
    touch();
    const beat = window.setInterval(() => document.visibilityState === "visible" && touch(), 30_000);
    const onVisible = () => {
      if (document.visibilityState === "hidden") return touch();
      if (recentlySeen()) touch();
      else onAway();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(beat);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [onAway]);
  return <>{children}</>;
}

function LockScreen({ email, onUnlock }: { email: string; onUnlock: () => void }) {
  const canPasskey = passkeySupported() && hasPasskeyHere();
  const [usePassword, setUsePassword] = useState(!canPasskey);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const withPasskey = async () => {
    setError("");
    setBusy(true);
    try {
      await passkeySignIn();
      onUnlock();
    } catch (e) {
      if (!isCancelled(e)) setError((e as Error).message);
    }
    setBusy(false);
  };

  const withPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    setPassword("");
    if (error) return setError(error.message === "Invalid login credentials" ? "Wrong password." : error.message);
    rememberEmail(email);
    markFreshSignIn();
    onUnlock();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="ui-pop w-full max-w-sm space-y-6 rounded-2xl border border-border bg-card p-8 text-center shadow-xl">
        <img src="/logo.png" alt="" className="mx-auto h-14 w-14 rounded-2xl shadow-md ring-1 ring-border" />
        <div>
          <h1 className="text-xl font-bold tracking-tight">Locked</h1>
          <p className="mt-1 text-xs text-muted-foreground">Away for more than 5 minutes.</p>
        </div>

        {error && <p className="rounded-lg bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">{error}</p>}

        {!usePassword ? (
          <button
            type="button"
            autoFocus
            onClick={() => void withPasskey()}
            disabled={busy}
            className="group mx-auto flex flex-col items-center gap-2 rounded-2xl px-6 py-4 text-sm font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
          >
            <Fingerprint className="h-14 w-14 transition-transform duration-300 group-hover:scale-110" strokeWidth={1.5} />
            {busy ? "Waiting…" : "Unlock"}
          </button>
        ) : (
          <form onSubmit={withPassword} className="space-y-3">
            <input
              autoFocus
              type="password"
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!password || busy}
              className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy ? "Checking…" : "Unlock"}
            </button>
          </form>
        )}

        <div className="flex justify-center gap-4 text-xs font-semibold text-muted-foreground">
          {canPasskey && (
            <button type="button" onClick={() => setUsePassword(!usePassword)} className="hover:text-foreground hover:underline">
              {usePassword ? "Use passkey" : "Use password"}
            </button>
          )}
          <button type="button" onClick={() => void supabase.auth.signOut()} className="hover:text-foreground hover:underline">
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

/** Gợi ý tạo passkey trên trình duyệt chưa có, để lần sau chỉ cần chạm vân tay. */
function SetupPasskeyHint() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(passkeySupported() && !hasPasskeyHere() && localStorage.getItem("passkey-hint-dismissed") !== "1");
  }, []);
  if (!show) return null;

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      await registerPasskey();
      setShow(false);
    } catch (e) {
      if (!isCancelled(e)) setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="ui-fade fixed bottom-20 left-1/2 z-40 w-[min(26rem,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border border-primary/30 bg-card p-4 shadow-xl sm:bottom-6">
      <div className="flex items-start gap-3">
        <Fingerprint className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="flex-1 space-y-2 text-sm">
          <p className="font-semibold">Unlock with one touch</p>
          <p className="text-xs text-muted-foreground">Create a passkey on this device: no email, password or PIN next time.</p>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <button
            type="button"
            onClick={() => void create()}
            disabled={busy}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
          >
            {busy ? "Waiting…" : "Create passkey"}
          </button>
        </div>
        <button
          type="button"
          aria-label="Not now"
          onClick={() => {
            localStorage.setItem("passkey-hint-dismissed", "1");
            setShow(false);
          }}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Yêu cầu đăng nhập từ thiết bị mới: so mã emoji rồi duyệt. */
function PairApprovals() {
  const [reqs, setReqs] = useState<PairRequest[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      pendingPairings(supabase).then((r) => alive && setReqs(r), () => {});
    };
    load();
    const t = window.setInterval(load, 4000);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const answer = async (r: PairRequest, approve: boolean) => {
    setError("");
    try {
      // Duyệt cần chính chủ: chạm passkey nếu máy này có
      if (approve && passkeySupported() && hasPasskeyHere()) await passkeySignIn();
      await answerPairing(supabase, r.id, approve);
      setReqs((x) => x.filter((y) => y.id !== r.id));
    } catch (e) {
      if (!isCancelled(e)) setError((e as Error).message);
    }
  };

  if (!reqs.length) return null;
  const r = reqs[0];
  return (
    <div className="ui-fade fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
      <div className="ui-pop w-full max-w-sm space-y-4 rounded-2xl border border-border bg-card p-6 text-center shadow-2xl">
        <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
        <div>
          <h2 className="text-lg font-bold">New sign-in request</h2>
          <p className="text-sm text-muted-foreground">{r.device || "Unknown device"}</p>
        </div>
        <p className="text-4xl tracking-widest">{r.code}</p>
        <p className="text-xs text-muted-foreground">Approve only if the new device shows the same emoji and you are the one signing in.</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => void answer(r, false)} className="flex-1 rounded-lg border border-border py-2 text-sm font-semibold hover:bg-muted">
            Deny
          </button>
          <button
            type="button"
            onClick={() => void answer(r, true)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary py-2 text-sm font-semibold text-primary-foreground"
          >
            <KeyRound className="h-4 w-4" /> Approve
          </button>
        </div>
      </div>
    </div>
  );
}
