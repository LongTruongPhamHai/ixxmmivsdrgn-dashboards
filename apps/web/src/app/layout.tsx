import type { Metadata } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans, Playfair_Display } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import { LockGate } from "@/components/lock-gate";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Kiểu báo in: tiêu đề serif đậm, chữ thân grotesk, số đơn cách.
const sans = IBM_Plex_Sans({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });
const serif = Playfair_Display({ subsets: ["latin", "vietnamese"], weight: ["700", "900"], style: ["normal", "italic"], variable: "--font-serif" });
const mono = IBM_Plex_Mono({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600"], variable: "--font-plex-mono" });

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
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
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
