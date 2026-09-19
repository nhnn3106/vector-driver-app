import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DriverColors } from '../constants/driver-theme';

export function ScreenHeader({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: DriverColors.background,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: DriverColors.heading,
  },
});
