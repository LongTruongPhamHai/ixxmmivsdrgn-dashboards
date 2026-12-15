"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { getNotices, readNoticeIds, saveNoticeIds, type AppNotice } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const SHOWN = "notices-shown"; // id đã bật thông báo hệ thống, để không bật lại

/** Chuông thông báo trên thanh menu: số chưa đọc + thẻ danh sách. Có thể bật thông báo của trình duyệt. */
export function NotificationBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [list, setList] = useState<AppNotice[]>([]);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const items = await getNotices(supabase, localStorage.getItem("invest-reviewed")).catch(() => []);
    const r = readNoticeIds(localStorage);
    setList(items);
    setRead(r);
    // Thông báo hệ thống cho mục mới (chưa đọc, chưa từng bật)
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      const shown = readNoticeIds({ getItem: () => localStorage.getItem(SHOWN) });
      for (const n of items.filter((x) => !r.has(x.id) && !shown.has(x.id))) {
        new Notification(n.title, { body: n.body, tag: n.id, icon: "/logo.png" });
        shown.add(n.id);
      }
      saveNoticeIds({ setItem: (_k, v) => localStorage.setItem(SHOWN, v) }, shown);
    }
  }, []);

  useEffect(() => {
    setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    void load();
    const id = setInterval(() => void load(), 5 * 60_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => (clearInterval(id), window.removeEventListener("focus", onFocus));
  }, [load, pathname]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("mousedown", close), document.removeEventListener("keydown", esc));
  }, [open]);

  const mark = (ids: string[]) => {
    const r = new Set(read);
    ids.forEach((i) => r.add(i));
    saveNoticeIds(localStorage, r);
    setRead(r);
  };
  const unread = list.filter((n) => !read.has(n.id));

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread.length ? ` (${unread.length} unread)` : ""}`}
        aria-expanded={open}
        className="relative p-2 text-muted-foreground hover:text-foreground"
      >
        <Bell className="h-5 w-5" />
        {unread.length > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground tabular-nums">
            {unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="ui-pop absolute right-0 z-40 mt-1 w-[min(22rem,calc(100vw-1.5rem))] border-2 border-foreground bg-popover text-popover-foreground">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-xs font-bold uppercase tracking-[0.14em]">Notifications</p>
            {unread.length > 0 && (
              <button type="button" onClick={() => mark(unread.map((n) => n.id))} className="text-xs font-semibold text-primary hover:underline">
                Mark all read
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {list.map((n) => {
              const isRead = read.has(n.id);
              return (
                <li key={n.id} className="border-b border-border last:border-0">
                  <button
                    type="button"
                    onClick={() => {
                      mark([n.id]);
                      setOpen(false);
                      router.push(n.href);
                    }}
                    className={cn("flex w-full gap-3 px-3 py-2.5 text-left hover:bg-muted", isRead && "opacity-55")}
                  >
                    <span className="text-lg leading-none">{n.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-sm font-semibold", n.tone === "danger" && "text-rose-500", n.tone === "warn" && "text-amber-600 dark:text-amber-400")}>{n.title}</span>
                      <span className="block text-xs text-muted-foreground">{n.body}</span>
                    </span>
                    {!isRead && <span className="mt-1.5 h-2 w-2 shrink-0 bg-primary" aria-label="unread" />}
                  </button>
                </li>
              );
            })}
            {!list.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</li>}
          </ul>
          {perm === "default" && (
            <button
              type="button"
              onClick={() => void Notification.requestPermission().then((p) => (setPerm(p), p === "granted" && void load()))}
              className="w-full border-t border-border px-3 py-2 text-left text-xs font-semibold text-primary hover:bg-muted"
            >
              🔔 Also show them as browser notifications
            </button>
          )}
        </div>
      )}
    </div>
  );
}
