import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface MetricCardProps {
  title: string;
  value: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}

export function MetricCard({ title, value, iconName, iconColor = '#0056D2' }: MetricCardProps) {
  return (
    <View className="bg-background-main flex-1 p-3 rounded-2xl shadow-sm border border-border mr-2 last:mr-0 flex-row items-center space-x-3">
      <View className="bg-background-surface p-2 rounded-full">
        <Ionicons name={iconName} size={20} color={iconColor} />
      </View>
      <View>
        <Text className="text-text-muted text-xs font-medium mb-0.5">{title}</Text>
        <Text className="text-text-heading font-bold text-sm">{value}</Text>
      </View>
    </View>
  );
}
