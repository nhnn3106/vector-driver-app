import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { DriverColors, DriverRadii } from '@/constants/driver-theme';

interface AvailabilityPillProps {
  label?: string;
}

export function AvailabilityPill({ label = 'Đang làm việc' }: AvailabilityPillProps) {
  const pulse = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 900, useNativeDriver: true }),
      ]),
    );

    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.dot, { opacity: pulse, transform: [{ scale: pulse }] }]} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.background,
  },
  dot: {
    width: 9,
    height: 9,
    marginRight: 8,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.success,
  },
  label: {
    color: DriverColors.heading,
    fontSize: 15,
    fontWeight: '700',
  },
});
