import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DriverColors } from '@/constants/driver-theme';
import { DiscoveryTab } from '../types';

interface OrderTabsProps {
  activeTab: DiscoveryTab;
  onChange: (tab: DiscoveryTab) => void;
}

const tabs: Array<{ key: DiscoveryTab; label: string }> = [
  { key: 'home', label: 'Trang chủ' },
  { key: 'long-haul', label: 'Trên 50 km' },
  { key: 'other', label: 'Khác' },
];

export function OrderTabs({ activeTab, onChange }: OrderTabsProps) {
  return (
    <View style={styles.container}>
      {tabs.map((tab) => {
        const isActive = tab.key === activeTab;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
          >
            <Text style={[styles.label, isActive && styles.activeLabel]}>{tab.label}</Text>
            {isActive && <View style={styles.indicator} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 10,
  },
  tabPressed: {
    opacity: 0.68,
  },
  label: {
    color: DriverColors.body,
    fontSize: 15,
    fontWeight: '600',
  },
  activeLabel: {
    color: DriverColors.primary,
    fontWeight: '800',
  },
  indicator: {
    position: 'absolute',
    right: 16,
    bottom: -1,
    left: 16,
    height: 3,
    borderRadius: 3,
    backgroundColor: DriverColors.primary,
  },
});
