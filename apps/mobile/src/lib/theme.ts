import "expo-sqlite/localStorage/install";
import { useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";
import { setDateFormat, type DateFormat } from "@notebook/shared";

// Màu gần với bảng màu web (globals.css), dạng hex cho React Native.
const light = {
  scheme: "light" as "light" | "dark",
  bg: "#ffffff",
  card: "#ffffff",
  muted: "#f4f4f5",
  border: "#e4e4e7",
  text: "#18181b",
  subtle: "#71717a",
  primary: "#1d7fe0",
  onPrimary: "#ffffff",
  danger: "#e11d48",
  warn: "#d97706",
  warnBg: "#fef3c7",
};

const dark: typeof light = {
  scheme: "dark",
  bg: "#0a0a0a",
  card: "#171717",
  muted: "#262626",
  border: "#2e2e2e",
  text: "#fafafa",
  subtle: "#a1a1aa",
  primary: "#3b93ee",
  onPrimary: "#ffffff",
  danger: "#fb7185",
  warn: "#fbbf24",
  warnBg: "#3a2a05",
};

export type Colors = typeof light;

// Lựa chọn giao diện của người dùng, lưu trên máy. "system" = theo cài đặt điện thoại.
export type ThemePref = "system" | "light" | "dark";
const THEME_KEY = "app-theme";
const listeners = new Set<() => void>();

function readPref(): ThemePref {
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : "system";
}

export function setThemePref(pref: ThemePref) {
  localStorage.setItem(THEME_KEY, pref);
  listeners.forEach((l) => l());
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readPref,
  );
}

// Định dạng ngày (DD/MM/YYYY hoặc YYYY/MM/DD), lưu trên máy.
const DATE_KEY = "date-format";
const readDate = (): DateFormat => (localStorage.getItem(DATE_KEY) === "ymd" ? "ymd" : "dmy");
setDateFormat(readDate());

export function setDateFormatPref(f: DateFormat) {
  localStorage.setItem(DATE_KEY, f);
  setDateFormat(f);
  listeners.forEach((l) => l());
}

export function useDateFormatPref(): DateFormat {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readDate,
  );
}

export function useColors(): Colors {
  useDateFormatPref(); // màn nào dùng màu cũng vẽ lại khi đổi định dạng ngày
  const system = useColorScheme();
  const pref = useThemePref();
  const resolved = pref === "system" ? system : pref;
  return resolved === "dark" ? dark : light;
}
