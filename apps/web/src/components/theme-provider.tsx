"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Theme = "system" | "light" | "dark" | "dark-blue" | "dark-emerald" | "dark-purple";

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  mounted: boolean;
}

const ThemeContext = createContext<ThemeState>({
  theme: "system",
  setTheme: () => {},
  mounted: false,
});

export const themeClasses = ["theme-dark-blue", "theme-dark-emerald", "theme-dark-purple"];

export function applyTheme(theme: Theme) {
  if (typeof window === "undefined") return;

  const root = window.document.documentElement;
  root.classList.remove("dark");
  themeClasses.forEach((cls) => root.classList.remove(cls));

  let resolved: Theme = theme;
  if (theme === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  if (resolved === "dark") {
    root.classList.add("dark");
  } else if (resolved !== "light") {
    // Các theme tối phụ (dark-blue…) = class dark + class riêng
    root.classList.add("dark", `theme-${resolved}`);
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("system");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = (localStorage.getItem("app-theme") as Theme | null) ?? "system";
    setThemeState(stored);
    applyTheme(stored);
    setMounted(true);
  }, []);

  const setTheme = (next: Theme) => {
    setThemeState(next);
    localStorage.setItem("app-theme", next);
    applyTheme(next);
  };

  // Theo dõi thay đổi giao diện hệ thống khi đang ở chế độ "system"
  useEffect(() => {
    if (theme !== "system") return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => applyTheme("system");
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, mounted }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
