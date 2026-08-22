import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';

interface MetricCardProps {
  title: string;
  value: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}

export function MetricCard({ title, value, iconName, iconColor = DriverColors.primary }: MetricCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconContainer}>
        <Ionicons name={iconName} size={20} color={iconColor} />
      </View>
      <View style={styles.content}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  iconContainer: {
    marginRight: 8,
    padding: 8,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.surface,
  },
  content: {
    flexShrink: 1,
  },
  title: {
    marginBottom: 2,
    color: DriverColors.muted,
    fontSize: 12,
    fontWeight: '500',
  },
  value: {
    color: DriverColors.heading,
    fontSize: 14,
    fontWeight: '700',
  },
});
