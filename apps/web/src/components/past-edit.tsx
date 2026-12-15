"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Lock, LockOpen } from "lucide-react";
import { pastEditUntil, setPastEdit, subscribePastEdit, errorMessage } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { hasPasskeyHere, isCancelled, passkeySignIn, passkeySupported } from "@/lib/passkey";

/** true khi đang mở khoá sửa ngày cũ. */
export function usePastEdit(): boolean {
  return useSyncExternalStore(subscribePastEdit, () => pastEditUntil() > 0, () => false);
}

/** Nút trong Profile: mở / khoá chế độ sửa dữ liệu ngày cũ, mở cần xác thực lại. */
export function PastEditToggle() {
  const on = usePastEdit();
  const until = useSyncExternalStore(subscribePastEdit, pastEditUntil, () => 0);
  const { user } = useAuth();
  const canPasskey = passkeySupported() && hasPasskeyHere();
  const [asking, setAsking] = useState(false);
  const [usePw, setUsePw] = useState(!canPasskey);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const done = () => (setPastEdit(true), setAsking(false), setPw(""), setErr(""));
  const viaPasskey = async () => {
    setBusy(true);
    setErr("");
    try {
      await passkeySignIn();
      done();
    } catch (e) {
      if (!isCancelled(e)) setErr(errorMessage(e));
    }
    setBusy(false);
  };
  const viaPassword = async (e: FormEvent) => {
    e.preventDefault();
    const email = user?.email;
    if (!email) return setErr("No email on this account — use a passkey.");
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (error) return setErr(error.message === "Invalid login credentials" ? "Wrong password." : error.message);
    done();
  };

  return (
    <div className="space-y-3 text-sm">
      <p className="text-muted-foreground">
        Past days are read only. Unlock to fix old tasks, log lines and reviews; it locks itself again after 15 minutes.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`inline-flex items-center gap-1.5 font-semibold ${on ? "text-primary" : ""}`}>
          {on ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          {on ? `Unlocked until ${new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Locked"}
        </span>
        {on ? (
          <button type="button" onClick={() => setPastEdit(false)} className="border border-foreground px-3 py-1.5 text-xs font-bold uppercase tracking-wider hover:bg-muted">
            Lock now
          </button>
        ) : (
          !asking && (
            <button type="button" onClick={() => (setAsking(true), canPasskey && !usePw && void viaPasskey())} className="bg-primary px-3 py-1.5 font-semibold text-primary-foreground">
              Unlock editing
            </button>
          )
        )}
      </div>
      {asking && !on && (
        <div className="space-y-2 border-l-2 border-primary pl-3">
          <p className="text-xs font-semibold">Confirm it&apos;s you</p>
          {usePw ? (
            <form onSubmit={viaPassword} className="flex flex-wrap gap-2">
              <input
                autoFocus
                type="password"
                autoComplete="current-password"
                placeholder="Password"
                value={pw}
                disabled={busy}
                onChange={(e) => setPw(e.target.value)}
                className="min-w-0 flex-1 border border-input px-3 py-1.5"
              />
              <button type="submit" disabled={!pw || busy} className="bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-50">
                {busy ? "Checking…" : "Confirm"}
              </button>
            </form>
          ) : (
            <button type="button" disabled={busy} onClick={() => void viaPasskey()} className="bg-primary px-3 py-1.5 font-semibold text-primary-foreground disabled:opacity-50">
              {busy ? "Waiting…" : "Use passkey"}
            </button>
          )}
          {err && <p className="text-xs font-semibold text-destructive">{err}</p>}
          <div className="flex gap-3 text-xs font-semibold text-muted-foreground">
            {canPasskey && (
              <button type="button" onClick={() => setUsePw(!usePw)} className="hover:text-foreground hover:underline">
                {usePw ? "Use passkey" : "Use password"}
              </button>
            )}
            <button type="button" onClick={() => (setAsking(false), setErr(""))} className="hover:text-foreground hover:underline">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
