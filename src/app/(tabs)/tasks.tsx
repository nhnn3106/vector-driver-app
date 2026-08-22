import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { DriverColors, DriverRadii } from '@/constants/driver-theme';
import { AvailabilityPill } from '@/features/order-discovery/components/AvailabilityPill';
import { OrderCard } from '@/features/order-discovery/components/OrderCard';
import { OrderEmptyState } from '@/features/order-discovery/components/OrderEmptyState';
import { OrderFilterSheet } from '@/features/order-discovery/components/OrderFilterSheet';
import { OrderTabs } from '@/features/order-discovery/components/OrderTabs';
import { demoOrders } from '@/features/order-discovery/data/demoOrders';
import { DiscoveryTab, OrderFilters } from '@/features/order-discovery/types';

export default function TasksScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('home');
  const [filters, setFilters] = useState<OrderFilters>({});
  const [filterVisible, setFilterVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimeout.current) {
        clearTimeout(refreshTimeout.current);
      }
    };
  }, []);

  const visibleOrders = useMemo(
    () => demoOrders.filter((order) => (
      order.bucket === activeTab
      && (!filters.service || order.service === filters.service)
      && (!filters.vehicle || order.vehicle === filters.vehicle)
    )),
    [activeTab, filters],
  );

  const resetFilters = useCallback(() => setFilters({}), []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refreshTimeout.current = setTimeout(() => setRefreshing(false), 500);
  }, []);

  const removeFilter = (key: keyof OrderFilters) => {
    setFilters((current) => ({ ...current, [key]: undefined }));
  };

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.header}>
        <View style={styles.topRow}>
          <AvailabilityPill />
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thông báo"
              onPress={() => Alert.alert('Thông báo', 'Bạn chưa có thông báo mới.')}
              style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
            >
              <Ionicons name="notifications-outline" size={22} color={DriverColors.heading} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Lọc đơn hàng"
              onPress={() => setFilterVisible(true)}
              style={({ pressed }) => [styles.filterButton, pressed && styles.iconButtonPressed]}
            >
              <Ionicons name="options-outline" size={22} color={DriverColors.primary} />
            </Pressable>
          </View>
        </View>
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>NHẬN ĐƠN</Text>
            <Text style={styles.title}>Chọn chuyến phù hợp</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countText}>{visibleOrders.length} đơn</Text>
          </View>
        </View>
      </View>

      <OrderTabs activeTab={activeTab} onChange={setActiveTab} />

      {(filters.service || filters.vehicle) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
          {filters.service && (
            <FilterChip label={filters.service} onRemove={() => removeFilter('service')} />
          )}
          {filters.vehicle && (
            <FilterChip label={filters.vehicle} onRemove={() => removeFilter('vehicle')} />
          )}
          <Pressable onPress={resetFilters} style={({ pressed }) => [styles.clearAllButton, pressed && styles.iconButtonPressed]}>
            <Text style={styles.clearAllText}>Xóa tất cả</Text>
          </Pressable>
        </ScrollView>
      )}

      <FlatList
        data={visibleOrders}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <OrderCard
            order={item}
            onPress={() => router.push(`/(tabs)/tasks/${item.id}` as never)}
          />
        )}
        contentContainerStyle={[styles.listContent, visibleOrders.length === 0 && styles.emptyListContent]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={DriverColors.primary} />}
        ListHeaderComponent={visibleOrders.length > 0 ? <Text style={styles.listCaption}>Đơn đang sẵn sàng gần bạn</Text> : null}
        ListEmptyComponent={<OrderEmptyState onReset={resetFilters} />}
        showsVerticalScrollIndicator={false}
      />

      <OrderFilterSheet
        visible={filterVisible}
        filters={filters}
        onClose={() => setFilterVisible(false)}
        onApply={setFilters}
        onReset={resetFilters}
      />
    </SafeAreaView>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <View style={styles.filterChip}>
      <Text style={styles.filterChipText}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Xóa bộ lọc ${label}`} onPress={onRemove} hitSlop={8}>
        <Ionicons name="close" size={16} color={DriverColors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DriverColors.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    flexDirection: 'row',
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 42,
    height: 42,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.background,
  },
  filterButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 42,
    height: 42,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: DriverColors.primary,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.surface,
  },
  iconButtonPressed: {
    opacity: 0.76,
    transform: [{ scale: 0.96 }],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  eyebrow: {
    marginBottom: 5,
    color: DriverColors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: DriverColors.heading,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.surface,
  },
  countText: {
    color: DriverColors.body,
    fontSize: 13,
    fontWeight: '800',
  },
  filterChips: {
    alignItems: 'center',
    minHeight: 58,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: DriverColors.primary,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.surface,
  },
  filterChipText: {
    marginRight: 5,
    color: DriverColors.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  clearAllButton: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  clearAllText: {
    color: DriverColors.body,
    fontSize: 13,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 112,
    backgroundColor: DriverColors.surface,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  listCaption: {
    marginBottom: 12,
    color: DriverColors.body,
    fontSize: 14,
    fontWeight: '700',
  },
});
