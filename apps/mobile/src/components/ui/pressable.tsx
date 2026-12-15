import { forwardRef, useRef, useState, type ComponentRef } from "react";
import { Animated, Pressable as RNPressable, type PressableProps, type View } from "react-native";

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

/**
 * Pressable có phản hồi khi chạm: lún nhẹ (spring) rồi bật lại. Dùng thay cho Pressable của react-native.
 * `style` vẫn nhận hàm ({ pressed }). Animated không gọi style dạng hàm, nên tự giữ trạng thái `pressed`
 * và truyền style dạng object (trước đây style dạng hàm bị bỏ qua: nút + không hiện).
 */
export const Pressable = forwardRef<ComponentRef<typeof View>, PressableProps & { scaleTo?: number }>(function Pressable(
  { scaleTo = 0.96, style, onPressIn, onPressOut, disabled, ...rest },
  ref,
) {
  const scale = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();
  const base = typeof style === "function" ? style({ pressed, hovered: false }) : style;

  return (
    <AnimatedPressable
      ref={ref}
      disabled={disabled}
      onPressIn={(e) => {
        setPressed(true);
        if (!disabled) to(scaleTo);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        setPressed(false);
        to(1);
        onPressOut?.(e);
      }}
      style={[base, { transform: [{ scale }] }]}
      {...rest}
    />
  );
});
