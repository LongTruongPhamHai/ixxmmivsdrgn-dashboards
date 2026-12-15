import type { ComponentType, ReactNode } from "react";
import { Text, View, type ColorValue, type StyleProp, type TextStyle } from "react-native";
import type { LucideProps } from "lucide-react-native";

export type LucideIcon = ComponentType<LucideProps>;

/** Lucide icon with the app's defaults (same set as the web app): 18px, stroke 1.75. */
export function Icon({ as: I, color, size = 18, strokeWidth = 1.75 }: { as: LucideIcon; color: ColorValue; size?: number; strokeWidth?: number }) {
  return <I color={color as string} size={size} strokeWidth={strokeWidth} />;
}

/** Icon followed by a label on one line, e.g. [⚙] Categories. */
export function IconLabel({
  as,
  color,
  size = 15,
  gap = 6,
  style,
  children,
}: {
  as: LucideIcon;
  color: ColorValue;
  size?: number;
  gap?: number;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap }}>
      <Icon as={as} color={color} size={size} />
      <Text style={[{ color }, style]}>{children}</Text>
    </View>
  );
}
