import React, { useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Duration, SpringSlide, timing } from '@/constants/motion';

interface TabIconProps {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
}

/** Icon ở thanh tab dưới: nảy nhẹ một lần khi tab được chọn. */
export function TabIcon({ name, color, focused }: TabIconProps) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!focused) return;
    scale.value = withSequence(withTiming(0.86, timing(Duration.fast / 2)), withSpring(1, SpringSlide));
  }, [focused, scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={animatedStyle}>
      <Ionicons name={name} size={20} color={color} />
    </Animated.View>
  );
}
