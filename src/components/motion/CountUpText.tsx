import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Text, type StyleProp, type TextStyle } from 'react-native';
import { Duration } from '@/constants/motion';

interface CountUpTextProps {
  value: number;
  /** Định dạng con số đang chạy, vd. formatVnd. */
  format: (value: number) => string;
  style?: StyleProp<TextStyle>;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Con số chạy từ giá trị cũ tới giá trị mới (số dư ví). Lần đầu hiện thẳng giá trị,
 * chỉ chạy khi số thay đổi sau đó — mở màn hình không phải chờ số đếm từ 0.
 * Bỏ qua khi máy bật "giảm chuyển động".
 */
export function CountUpText({ value, format, style }: CountUpTextProps) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);
  const reduceMotion = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      reduceMotion.current = enabled;
    });
  }, []);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    if (reduceMotion.current || !Number.isFinite(value)) {
      shownRef.current = value;
      setShown(value);
      return;
    }

    const duration = Duration.slow * 2;
    const start = Date.now();
    let frame = requestAnimationFrame(function tick() {
      const progress = Math.min(1, (Date.now() - start) / duration);
      const next = Math.round(from + (value - from) * easeOut(progress));
      shownRef.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <Text style={style}>{format(shown)}</Text>;
}
