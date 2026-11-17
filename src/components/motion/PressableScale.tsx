import React from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SpringPress } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type PressableScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  /** Tỉ lệ khi đang nhấn. Thẻ lớn nên để gần 1 hơn (0.98), nút nhỏ có thể 0.94. */
  scaleTo?: number;
  /** Nhận cho tương thích với TouchableOpacity cũ; không dùng (phản hồi là co nhẹ, không mờ). */
  activeOpacity?: number;
};

/**
 * Nút bấm dùng chung thay cho TouchableOpacity: co nhẹ khi nhấn, bật lại khi thả,
 * chạy trên UI thread. Chỉ đụng `transform` nên `opacity` trong style (vd. nút bị
 * khoá mờ đi) vẫn giữ nguyên; đừng đặt `transform` trong style của chính nút này.
 */
export function PressableScale({
  style,
  scaleTo = 0.97,
  activeOpacity: _activeOpacity,
  onPressIn,
  onPressOut,
  children,
  ...rest
}: PressableScaleProps) {
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * (1 - scaleTo) }],
  }));

  const handlePressIn = (event: GestureResponderEvent) => {
    pressed.value = withSpring(1, SpringPress);
    onPressIn?.(event);
  };

  const handlePressOut = (event: GestureResponderEvent) => {
    pressed.value = withSpring(0, SpringPress);
    onPressOut?.(event);
  };

  return (
    <AnimatedPressable {...rest} onPressIn={handlePressIn} onPressOut={handlePressOut} style={[style, animatedStyle]}>
      {children}
    </AnimatedPressable>
  );
}
