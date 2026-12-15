"use client";

import { setDateFormat } from "@notebook/shared";
// Định dạng ngày đã chọn trên máy này (Profile → Appearance).
if (typeof window !== "undefined" && localStorage.getItem("date-format") === "ymd") setDateFormat("ymd");

import { useEffect, type ReactNode } from "react";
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
      <nav className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-1 px-4 py-2 sm:px-6">
          <Link href="/" className="group mr-3 flex items-center gap-2 font-bold tracking-tight">
            <img src="/logo.png" alt="" className="h-7 w-7 rounded-lg ring-1 ring-border transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" />
            <span className="hidden sm:inline">Ixxmmivsdrgn Dashboards</span>
          </Link>
          {/* Màn hình lớn: menu trên cùng */}
          <div className="hidden flex-1 items-center gap-1 sm:flex">
            {LINKS.map((l) => (
              <NavLink key={l.href} {...l} active={pathname === l.href} />
            ))}
          </div>
        </div>
      </nav>

      {children}

      {/* Điện thoại: menu dưới đáy, dễ bấm bằng ngón cái */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-background/95 backdrop-blur sm:hidden">
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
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
      className={`group flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
        active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      <Icon className="h-4 w-4 transition-transform duration-200 group-hover:scale-110" />
      {label}
    </Link>
  );
}
