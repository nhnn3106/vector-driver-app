import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';

import { DriverColors } from '../constants/driver-theme';
import type { DemandHeatmapMapProps } from './DemandHeatmapMap.types';

const LEVEL_COLOR = { HIGH: '#EF4444', MEDIUM: '#F59E0B', LOW: '#22C55E' } as const;
const LEVEL_LABEL = { HIGH: 'Cao', MEDIUM: 'Vừa', LOW: 'Thấp' } as const;

// Web has no Mapbox WebView; list the hottest cells so the flow stays testable.
export default function DemandHeatmapMap({ cells, onSelectCell }: DemandHeatmapMapProps) {
  return (
    <View style={styles.container}>
      <Ionicons name="map-outline" size={28} color={DriverColors.muted} />
      <Text style={styles.title}>Bản đồ heatmap có trên ứng dụng di động</Text>
      <ScrollView style={styles.list}>
        {cells.map((cell) => (
          <PressableScale
            key={`${cell.lat},${cell.lng}`}
            style={styles.row}
            onPress={() => onSelectCell(cell)}
          >
            <View style={[styles.dot, { backgroundColor: LEVEL_COLOR[cell.level] }]} />
            <Text style={styles.rowText}>
              {cell.lat.toFixed(3)}, {cell.lng.toFixed(3)} · {cell.orders} đơn · {cell.drivers} tài xế
            </Text>
            <Text style={styles.rowLevel}>{LEVEL_LABEL[cell.level]}</Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    paddingTop: 32,
    backgroundColor: DriverColors.surface,
  },
  title: { marginTop: 8, color: DriverColors.body, fontSize: 14, fontWeight: '700' },
  list: { width: '100%', marginTop: 16, paddingHorizontal: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DriverColors.border,
    backgroundColor: DriverColors.background,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  rowText: { flex: 1, color: DriverColors.heading, fontSize: 13, fontWeight: '600' },
  rowLevel: { color: DriverColors.body, fontSize: 12, fontWeight: '700' },
});
