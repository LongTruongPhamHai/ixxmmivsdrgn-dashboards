import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { LockGate } from "@/components/lock-gate";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "Ixxmmivsdrgn Dashboards",
  description: "Daily log notebook: tasks, log and review",
  robots: { index: false, follow: false },
};

// Chạy trước khi React hydrate để không bị nháy sai theme.
// Giữ đồng bộ với applyTheme() trong components/theme-provider.tsx.
const themeScript = `
  (function() {
    try {
      var stored = localStorage.getItem('app-theme') || 'system';
      var root = document.documentElement;
      root.classList.remove('dark', 'theme-dark-blue', 'theme-dark-emerald', 'theme-dark-purple');
      var resolved = stored;
      if (stored === 'system') {
        resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      if (resolved === 'dark') {
        root.classList.add('dark');
      } else if (resolved !== 'light') {
        root.classList.add('dark', 'theme-' + resolved);
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <ThemeProvider>
          <AuthProvider>
            <LockGate>{children}</LockGate>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
