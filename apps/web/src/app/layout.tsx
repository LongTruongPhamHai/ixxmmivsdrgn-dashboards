import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/playfair-display/700.css";
import "@fontsource/playfair-display/900.css";
import "@fontsource/playfair-display/700-italic.css";
import "@fontsource/playfair-display/900-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import { AuthProvider } from "@/lib/auth-context";
import { LockGate } from "@/components/lock-gate";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

// Kiểu báo in: tiêu đề serif đậm, chữ thân grotesk, số đơn cách.
// Font tự host (@fontsource) để build không phụ thuộc Google Fonts.
const fontVars = {
  "--font-sans": '"IBM Plex Sans", system-ui, sans-serif',
  "--font-serif": '"Playfair Display", Georgia, serif',
  "--font-plex-mono": '"IBM Plex Mono", ui-monospace, monospace',
} as CSSProperties;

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
    <html lang="en" style={fontVars} suppressHydrationWarning>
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
