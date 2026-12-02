"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  PIN_LENGTH,
  checkPin,
  isValidPin,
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

    const evaluate = () => {
      const status = pinStatus(uid);
      if (status === "expired") {
        sessionStorage.removeItem(unlockedKey(uid));
        void supabase.auth.signOut();
        return setScreen("open"); // trang chủ sẽ chuyển về /login
      }
      if (status === "needs-setup") return setScreen("setup");
      setScreen(sessionStorage.getItem(unlockedKey(uid)) ? "open" : "locked");
    };
    evaluate();

    // Đang mở trang mà hết 24 giờ thì cũng đăng xuất.
    const expires = pinExpiresAt(uid);
    const timer = expires ? window.setTimeout(evaluate, Math.max(0, expires - Date.now()) + 1000) : undefined;
    return () => window.clearTimeout(timer);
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
        await setPin(uid, pin, sha256);
        unlock();
      }}
      onCheck={async (pin) => {
        const r = await checkPin(uid, pin, sha256);
        if (r.result === "ok") unlock();
        else if (r.result === "too-many") {
          await supabase.auth.signOut();
          return "Sai quá nhiều lần. Hãy đăng nhập lại bằng mật khẩu.";
        } else return `Sai mã PIN. Còn ${r.left} lần thử.`;
      }}
    />
  );
}

function PinScreen({
  mode,
  email,
  onSetup,
  onCheck,
}: {
  mode: "setup" | "locked";
  email: string;
  onSetup: (pin: string) => Promise<void>;
  onCheck: (pin: string) => Promise<string | undefined>;
}) {
  const [pin, setPinValue] = useState("");
  const [first, setFirst] = useState<string | null>(null); // lần nhập đầu khi tạo PIN
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), [first]);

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
        return setError("Hai lần nhập không khớp. Nhập lại từ đầu.");
      }
      setBusy(true);
      await onSetup(value);
      return;
    }
    setBusy(true);
    const msg = await onCheck(value);
    setBusy(false);
    setPinValue("");
    if (msg) setError(msg);
  };

  const title =
    mode === "locked" ? "Nhập mã PIN" : first === null ? "Tạo mã PIN 6 số" : "Nhập lại mã PIN";
  const hint =
    mode === "locked"
      ? "Trong 24 giờ kể từ lần đăng nhập bằng mật khẩu, chỉ cần mã PIN."
      : "Dùng để mở lại notebook trong 24 giờ tới mà không cần mật khẩu.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-sm bg-card border border-border rounded-2xl p-8 shadow-xl space-y-6 text-center">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight">{title}</h1>
          <p className="text-muted-foreground text-xs font-medium">{email}</p>
        </div>
        <p className="text-xs text-muted-foreground">{hint}</p>

        {error && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="relative" onClick={() => inputRef.current?.focus()}>
          <input
            ref={inputRef}
            aria-label="Mã PIN"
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

        {mode === "locked" && (
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Quên PIN? Đăng nhập bằng mật khẩu
          </button>
        )}
      </div>
    </div>
  );
}
