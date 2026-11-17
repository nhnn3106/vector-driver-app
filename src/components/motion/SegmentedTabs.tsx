import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { SpringSlide } from '@/constants/motion';
import { DriverColors } from '@/constants/driver-theme';
import { PressableScale } from './PressableScale';

const PADDING = 4;

export interface SegmentedTab<T extends string> {
  key: T;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

interface SegmentedTabsProps<T extends string> {
  tabs: readonly SegmentedTab<T>[];
  value: T;
  onChange: (key: T) => void;
}

/** Bộ chuyển tab trong màn hình: nền trắng của tab đang chọn trượt sang tab mới. */
export function SegmentedTabs<T extends string>({ tabs, value, onChange }: SegmentedTabsProps<T>) {
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.key === value));
  const segmentWidth = trackWidth > 0 ? (trackWidth - PADDING * 2) / tabs.length : 0;
  const offset = useSharedValue(0);

  useEffect(() => {
    offset.value = withSpring(activeIndex * segmentWidth, SpringSlide);
  }, [activeIndex, segmentWidth, offset]);

  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const handleLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);

  return (
    <View style={styles.track} onLayout={handleLayout} accessibilityRole="tablist">
      {segmentWidth > 0 && <Animated.View style={[styles.indicator, { width: segmentWidth }, indicatorStyle]} />}
      {tabs.map((tab) => {
        const active = tab.key === value;
        const color = active ? DriverColors.primary : '#64748B';
        return (
          <PressableScale
            key={tab.key}
            style={styles.segment}
            scaleTo={0.96}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            {tab.icon && <Ionicons name={tab.icon} size={16} color={color} />}
            <Text style={[styles.label, { color }]}>{tab.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PADDING,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  indicator: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
});
