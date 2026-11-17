import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';

import { demandApi } from '../../api/demandApi';
import DemandHeatmapMap from '../../components/DemandHeatmapMap';
import { DriverColors, DriverRadii, DriverShadow } from '../../constants/driver-theme';
import { useTaskStore } from '../../store/useTaskStore';
import type { DemandCell, DemandHeatmap, DemandLevel } from '../../types';

const REFRESH_INTERVAL_MS = 60_000;
// Khớp CELL_SIZE_DEG của dispatcher-service, dùng khi backend cũ chưa trả cellSizeDeg.
const DEFAULT_CELL_SIZE_DEG = 0.01;

const LEVEL_META: Record<DemandLevel, { label: string; color: string; hint: string }> = {
  HIGH: { label: 'Cao', color: '#EF4444', hint: 'Nhiều đơn, ít tài xế — nên di chuyển tới khu vực này.' },
  MEDIUM: { label: 'Vừa', color: '#F59E0B', hint: 'Có đơn, mức cạnh tranh trung bình.' },
  LOW: { label: 'Thấp', color: '#22C55E', hint: 'Ít đơn hoặc đã đủ tài xế.' },
};

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export const DemandScreen = () => {
  const location = useTaskStore((state) => state.location);
  const isFocused = useIsFocused();
  const [heatmap, setHeatmap] = useState<DemandHeatmap | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DemandCell | null>(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const latestLocation = useRef(location);
  latestLocation.current = location;
  const hasLocation = !!location;

  const load = useCallback(async () => {
    const current = latestLocation.current;
    if (!current) return;
    setIsLoading(true);
    try {
      const data = await demandApi.getHeatmap(current.latitude, current.longitude);
      setHeatmap(data);
      setError(null);
    } catch {
      setError('Không tải được dữ liệu khu vực. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Poll only while the tab is visible; the backend refreshes its grid every minute.
  useEffect(() => {
    if (!isFocused || !hasLocation) return;
    load();
    const timer = setInterval(load, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isFocused, hasLocation, load]);

  const cells = heatmap?.cells ?? [];
  const isEmpty = !!heatmap && !error && cells.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Khu vực nhiều đơn</Text>
          <Text style={styles.subtitle}>
            {heatmap ? `Cập nhật lúc ${formatTime(heatmap.generatedAt)}` : 'Đang chờ dữ liệu'}
          </Text>
        </View>
        <PressableScale style={styles.iconButton} onPress={load} disabled={isLoading || !hasLocation}>
          {isLoading ? (
            <ActivityIndicator size="small" color={DriverColors.primary} />
          ) : (
            <Ionicons name="refresh" size={20} color={DriverColors.primary} />
          )}
        </PressableScale>
      </View>

      <View style={styles.mapWrap}>
        <DemandHeatmapMap
          location={location}
          cells={cells}
          cellSizeDeg={heatmap?.cellSizeDeg ?? DEFAULT_CELL_SIZE_DEG}
          recenterKey={recenterKey}
          onSelectCell={setSelected}
        />

        {!hasLocation && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Chưa có vị trí của bạn. Hãy bật định vị để xem khu vực nhiều đơn.</Text>
          </View>
        )}
        {error && (
          <View style={[styles.banner, styles.bannerError]}>
            <Text style={styles.bannerText}>{error}</Text>
          </View>
        )}
        {isEmpty && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Hiện chưa có khu vực nào nhiều đơn quanh bạn.</Text>
          </View>
        )}

        <PressableScale style={styles.locateButton} onPress={() => setRecenterKey((key) => key + 1)}>
          <Ionicons name="locate" size={22} color={DriverColors.primary} />
        </PressableScale>

        <View style={styles.legend}>
          {(['LOW', 'MEDIUM', 'HIGH'] as DemandLevel[]).map((level) => (
            <View key={level} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: LEVEL_META[level].color }]} />
              <Text style={styles.legendText}>{LEVEL_META[level].label}</Text>
            </View>
          ))}
        </View>

        {selected && (
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View style={[styles.legendDot, { backgroundColor: LEVEL_META[selected.level].color }]} />
              <Text style={styles.sheetTitle}>Mức nhu cầu: {LEVEL_META[selected.level].label}</Text>
              <PressableScale onPress={() => setSelected(null)}>
                <Ionicons name="close" size={20} color={DriverColors.muted} />
              </PressableScale>
            </View>
            <View style={styles.statsRow}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{selected.orders}</Text>
                <Text style={styles.statLabel}>đơn gần đây</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{selected.drivers}</Text>
                <Text style={styles.statLabel}>tài xế rảnh</Text>
              </View>
            </View>
            <Text style={styles.hint}>{LEVEL_META[selected.level].hint}</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DriverColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  title: { fontSize: 18, fontWeight: '800', color: DriverColors.heading },
  subtitle: { marginTop: 2, fontSize: 12, color: DriverColors.muted },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: DriverRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DriverColors.surface,
  },
  mapWrap: { flex: 1 },
  banner: {
    position: 'absolute',
    top: 12,
    left: 16,
    right: 16,
    padding: 12,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  bannerError: { borderWidth: 1, borderColor: '#FCA5A5' },
  bannerText: { fontSize: 13, color: DriverColors.body, fontWeight: '600' },
  locateButton: {
    position: 'absolute',
    right: 16,
    bottom: 76,
    width: 44,
    height: 44,
    borderRadius: DriverRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  legend: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 12 },
  legendDot: { width: 12, height: 12, borderRadius: 3, marginRight: 6 },
  legendText: { fontSize: 12, fontWeight: '700', color: DriverColors.body },
  sheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    padding: 16,
    borderRadius: DriverRadii.medium,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center' },
  sheetTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: DriverColors.heading },
  statsRow: { flexDirection: 'row', marginTop: 12 },
  stat: { flex: 1 },
  statValue: { fontSize: 22, fontWeight: '800', color: DriverColors.heading },
  statLabel: { fontSize: 12, color: DriverColors.muted },
  hint: { marginTop: 10, fontSize: 13, color: DriverColors.body, lineHeight: 19 },
});
