"use client";

import { setDateFormat } from "@notebook/shared";
// Định dạng ngày đã chọn trên máy này (Profile → Appearance).
if (typeof window !== "undefined" && localStorage.getItem("date-format") === "ymd") setDateFormat("ymd");

import { useEffect, type ReactNode } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { NotificationBell } from "@/components/notification-bell";
import { ErrorListener } from "@/components/error-listener";
import { HistoryMenu } from "@/components/history-menu";
import { InputClear } from "@/components/input-clear";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, LineChart, NotebookPen, Target, UserRound, Wallet } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

const LINKS = [
  { href: "/", label: "Today", icon: NotebookPen },
  { href: "/expenses", label: "Expenses", icon: Wallet },
  { href: "/invest", label: "Invest", icon: LineChart },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/summary", label: "Summary", icon: BarChart3 },
  { href: "/profile", label: "Profile", icon: UserRound },
];

/** Khung chung của các trang sau khi đăng nhập: chặn khi chưa đăng nhập + menu điều hướng. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return null;

  return (
    <div className="min-h-screen pb-16 sm:pb-0">
      <BusyOverlay />
      <ErrorListener />
      <InputClear />
      <nav className="sticky top-0 z-40 border-b-2 border-foreground bg-background">
        <div className="mx-auto flex max-w-5xl items-center gap-1 px-4 sm:px-6">
          <Link href="/" className="mr-4 flex items-center gap-2 py-2">
            <img src="/logo.png" alt="" className="h-6 w-6 grayscale" />
            <span className="hidden font-heading text-xl font-black italic tracking-tight sm:inline">Ixxmmivsdrgn</span>
          </Link>
          {/* Màn hình lớn: menu trên cùng */}
          <div className="hidden flex-1 items-center gap-1 sm:flex">
            {LINKS.map((l) => (
              <NavLink key={l.href} {...l} active={pathname === l.href} />
            ))}
          </div>
          <div className="ml-auto flex items-center">
            <HistoryMenu />
            <NotificationBell />
          </div>
        </div>
      </nav>

      {children}

      {/* Điện thoại: menu dưới đáy, dễ bấm bằng ngón cái */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t-2 border-foreground bg-background pb-[env(safe-area-inset-bottom)] sm:hidden">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex min-w-0 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold tracking-tight ${
              pathname === href ? "text-primary" : "text-muted-foreground"
            }`}
          >
            <Icon className={`h-5 w-5 transition-transform duration-200 ${pathname === href ? "-translate-y-0.5 scale-110" : ""}`} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

function NavLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: typeof NotebookPen;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`border-b-2 px-2.5 py-3 text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
        active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-foreground hover:text-foreground"
      }`}
    >
      <span className="sr-only">
        <Icon />
      </span>
      {label}
    </Link>
  );
}
