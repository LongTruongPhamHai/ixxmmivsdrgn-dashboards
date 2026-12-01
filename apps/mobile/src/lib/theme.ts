import { useColorScheme } from "react-native";

// Màu gần với bảng màu web (globals.css), dạng hex cho React Native.
const light = {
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

export function useColors(): Colors {
  return useColorScheme() === "dark" ? dark : light;
}
