import { forwardRef, useRef, type ComponentRef } from "react";
import { Animated, Pressable as RNPressable, type PressableProps, type View } from "react-native";

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

/**
 * Pressable có phản hồi khi chạm: lún nhẹ (spring) rồi bật lại. Dùng thay cho Pressable của react-native.
 * `style` vẫn nhận hàm ({ pressed }) như bản gốc.
 */
export const Pressable = forwardRef<ComponentRef<typeof View>, PressableProps & { scaleTo?: number }>(function Pressable(
  { scaleTo = 0.96, style, onPressIn, onPressOut, disabled, ...rest },
  ref,
) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();

  return (
    <AnimatedPressable
      ref={ref}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) to(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        to(1);
        onPressOut?.(e);
      }}
      style={(state) => [typeof style === "function" ? style(state) : style, { transform: [{ scale }] }]}
      {...rest}
    />
  );
});
