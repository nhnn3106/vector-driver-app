import React, { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Duration, REVEAL_OFFSET, staggerDelay, timing } from '@/constants/motion';

interface RevealProps {
  /** Thứ tự trong màn hình / danh sách — phần tử sau vào trễ hơn một nhịp. */
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Bọc một thẻ hoặc một dòng danh sách để nó mờ dần + nhích lên lúc xuất hiện lần đầu.
 *
 * Dùng shared value thay cho layout animation (`entering`) của Reanimated: bản web của
 * `entering` tạm đặt phần tử thành `position: absolute` và bỏ `style`, làm các khối
 * chồng lên nhau. Cách này chạy giống hệt nhau trên Android, iOS và web.
 *
 * Reanimated giữ `opacity`/`transform` của lớp bọc này, nên đừng đặt hai thuộc tính đó
 * trong `style` truyền vào (đặt vào phần tử con).
 */
export function Reveal({ index = 0, style, children }: RevealProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(staggerDelay(index), withTiming(1, timing(Duration.slow)));
  }, [index, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * REVEAL_OFFSET }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}
