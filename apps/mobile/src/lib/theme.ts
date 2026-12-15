import "expo-sqlite/localStorage/install";
import { useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";
import { setDateFormat, type DateFormat } from "@notebook/shared";

// Ngôn ngữ thiết kế "báo in" (giống web, globals.css): giấy + mực, một màu nhấn đỏ son.
const light = {
  scheme: "light" as "light" | "dark",
  bg: "#f8f6f0",
  card: "#f8f6f0",
  muted: "#ebe8e0",
  border: "#2a272333",
  text: "#1c1a17",
  subtle: "#6b6760",
  primary: "#d2401f",
  onPrimary: "#ffffff",
  danger: "#c2261b",
  warn: "#a15c00",
  warnBg: "#f3e6c8",
};

const dark: typeof light = {
  scheme: "dark",
  bg: "#141311",
  card: "#141311",
  muted: "#25231f",
  border: "#f2efe733",
  text: "#f2efe7",
  subtle: "#a9a49a",
  primary: "#f06a45",
  onPrimary: "#141311",
  danger: "#f06a5a",
  warn: "#e0a43a",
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
