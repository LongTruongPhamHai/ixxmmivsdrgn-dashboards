"use client";

import { useCallback, useEffect, useState } from "react";
import {
  currentSessionId,
  describeDevice,
  formatDayVN,
  getSessions,
  revokeSession,
  timeAgo,
  type SignInSession, errorMessage } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Bảo mật: danh sách thiết bị đang đăng nhập, đăng xuất từng thiết bị. */
export function SecuritySessions() {
  const [list, setList] = useState<SignInSession[] | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    Promise.all([getSessions(supabase), currentSessionId(supabase)]).then(
      ([l, id]) => (setList(l), setMine(id)),
      (e: Error) => setError(errorMessage(e)),
    );
  }, []);
  useEffect(load, [load]);

  const revoke = async (s: SignInSession) => {
    if (!confirm(`Sign out ${describeDevice(s.user_agent).label}?`)) return;
    try {
      await revokeSession(supabase, s.id);
      load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!list) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const sorted = [...list].sort((a, b) => Number(b.id === mine) - Number(a.id === mine));
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        {list.length} device{list.length === 1 ? "" : "s"} signed in. Don’t recognise one? Sign it out (it stops working within an hour).
      </p>
      <ul className="divide-y divide-border">
        {sorted.map((s) => {
          const d = describeDevice(s.user_agent);
          const me = s.id === mine;
          return (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              <span className="text-xl">{d.icon}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  {d.label}
                  {me && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">This device</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground" title={s.user_agent ?? ""}>
                  Active {timeAgo(s.last_active)} · signed in {formatDayVN(s.created_at.slice(0, 10))}
                  {s.ip ? ` · IP ${s.ip}` : ""}
                </p>
              </div>
              {!me && (
                <button
                  type="button"
                  onClick={() => void revoke(s)}
                  className={cn("shrink-0 rounded-lg border border-border px-3 py-1 text-xs font-semibold hover:bg-destructive/10 hover:text-destructive")}
                >
                  Sign out
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
