"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  PIN_LENGTH,
  checkPin,
  isValidPin,
  markPasswordLogin,
  pinExpiresAt,
  pinStatus,
  setPin,
  type HashFn,
} from "@notebook/shared";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";

export const sha256: HashFn = async (text) => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
};

// Đã mở khoá trong tab này thì tải lại trang không phải nhập lại PIN.
const unlockedKey = (uid: string) => `pin-unlocked:${uid}`;

// Các trang này tự lo đăng nhập, không chặn bằng PIN.
const OPEN_PATHS = ["/login", "/reset-password"];

type Screen = "loading" | "open" | "setup" | "locked";

export function PinGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const [screen, setScreen] = useState<Screen>("loading");

  const uid = user?.id;
  const skip = OPEN_PATHS.includes(pathname);

  useEffect(() => {
    if (loading) return;
    if (!uid || skip) return setScreen("open");

    let retry: ReturnType<typeof setTimeout> | undefined;
    const evaluate = async () => {
      let status;
      try {
        status = await pinStatus(supabase, uid);
      } catch {
        // Không tải được PIN của tài khoản: thử lại sau, không bắt tạo PIN mới.
        retry = setTimeout(evaluate, 3000);
        return;
      }
      if (status === "expired") {
        sessionStorage.removeItem(unlockedKey(uid));
        void supabase.auth.signOut();
        return setScreen("open"); // trang chủ sẽ chuyển về /login
      }
      if (status === "needs-setup") return setScreen("setup");
      setScreen(sessionStorage.getItem(unlockedKey(uid)) ? "open" : "locked");
    };
    void evaluate();

    // Đang mở trang mà hết 24 giờ thì cũng đăng xuất.
    const expires = pinExpiresAt(uid);
    const timer = expires ? window.setTimeout(evaluate, Math.max(0, expires - Date.now()) + 1000) : undefined;
    return () => {
      window.clearTimeout(timer);
      clearTimeout(retry);
    };
  }, [uid, loading, skip]);

  if (skip || screen === "open") return <>{children}</>;
  if (screen === "loading" || !uid) return null;

  const unlock = () => {
    sessionStorage.setItem(unlockedKey(uid), "1");
    setScreen("open");
  };

  return (
    <PinScreen
      key={screen}
      mode={screen}
      email={user?.email ?? ""}
      onSetup={async (pin) => {
        await setPin(supabase, uid, pin, sha256);
        unlock();
      }}
      onCheck={async (pin) => {
        const r = await checkPin(supabase, uid, pin, sha256);
        if (r.result === "ok") unlock();
        else if (r.result === "too-many") {
          await supabase.auth.signOut();
          return "Too many wrong tries. Sign in with your password again.";
        } else return `Wrong PIN. ${r.left} tries left.`;
      }}
      onPassword={async (password) => {
        const { error } = await supabase.auth.signInWithPassword({ email: user?.email ?? "", password });
        if (error) return error.message === "Invalid login credentials" ? "Wrong password." : error.message;
        markPasswordLogin(uid); // tính lại 24 giờ
        unlock();
      }}
    />
  );
}

function PinScreen({
  mode,
  email,
  onSetup,
  onCheck,
  onPassword,
}: {
  mode: "setup" | "locked";
  email: string;
  onSetup: (pin: string) => Promise<void>;
  onCheck: (pin: string) => Promise<string | undefined>;
  onPassword: (password: string) => Promise<string | undefined>;
}) {
  // Màn khoá: mở bằng PIN hoặc bằng mật khẩu
  const [method, setMethod] = useState<"pin" | "password">("pin");
  const [password, setPassword] = useState("");
  const usePassword = mode === "locked" && method === "password";
  const submitPassword = async () => {
    if (!password || busy) return;
    setError("");
    setBusy(true);
    const msg = await onPassword(password);
    setBusy(false);
    setPassword("");
    if (msg) setError(msg);
  };
  const [pin, setPinValue] = useState("");
  const [first, setFirst] = useState<string | null>(null); // lần nhập đầu khi tạo PIN
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), [first, method]);

  const submit = async (value: string) => {
    if (!isValidPin(value) || busy) return;
    setError("");
    if (mode === "setup") {
      if (first === null) {
        setFirst(value);
        setPinValue("");
        return;
      }
      if (value !== first) {
        setFirst(null);
        setPinValue("");
        return setError("The two entries do not match. Start over.");
      }
      setBusy(true);
      try {
        await onSetup(value);
      } catch (e) {
        setBusy(false);
        setFirst(null);
        setPinValue("");
        setError(`Could not save PIN: ${(e as Error).message}`);
      }
      return;
    }
    setBusy(true);
    const msg = await onCheck(value);
    setBusy(false);
    setPinValue("");
    if (msg) setError(msg);
  };

  const title =
    usePassword ? "Enter password" : mode === "locked" ? "Enter PIN" : first === null ? "Create a 6-digit PIN" : "Confirm PIN";
  const hint =
    usePassword
      ? "Signing in with your password also restarts the 24-hour PIN window."
      : mode === "locked"
      ? "For 24 hours after a password sign-in, your PIN is enough."
      : "You only create it once. It works on every device for 24 hours after a password sign-in.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-8 shadow-xl space-y-6 text-center">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          <p className="text-muted-foreground text-xs font-medium">{email}</p>
        </div>
        {mode === "locked" && (
          <div className="flex rounded-lg border border-border p-0.5">
            {(["pin", "password"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMethod(m);
                  setError("");
                }}
                className={`flex-1 rounded-md px-3 py-1.5 text-xs font-semibold ${
                  method === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "pin" ? "PIN" : "Password"}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{hint}</p>

        {error && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        {usePassword ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitPassword();
            }}
            className="space-y-3"
          >
            <input
              autoFocus
              type="password"
              autoComplete="current-password"
              aria-label="Password"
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
              {busy ? "Signing in…" : "Unlock"}
            </button>
          </form>
        ) : (
        <div className="relative" onClick={() => inputRef.current?.focus()}>
          <input
            ref={inputRef}
            aria-label="PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={PIN_LENGTH}
            value={pin}
            disabled={busy}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "").slice(0, PIN_LENGTH);
              setPinValue(v);
              if (v.length === PIN_LENGTH) void submit(v);
            }}
            className="absolute inset-0 opacity-0"
          />
          <div className="flex justify-center gap-3">
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
              <span
                key={i}
                className={`h-3.5 w-3.5 rounded-full border-2 border-primary transition-colors ${
                  i < pin.length ? "bg-primary" : ""
                }`}
              />
            ))}
          </div>
        </div>
        )}

        {mode === "locked" && (
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="text-xs font-semibold text-muted-foreground hover:underline"
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}
