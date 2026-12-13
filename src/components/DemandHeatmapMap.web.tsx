import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';

import { DriverColors } from '../constants/driver-theme';
import { bandColor, bandIndexOf, DRIVER_ICON_COLOR } from './demandBands';
import type { DemandHeatmapMapProps } from './DemandHeatmapMap.types';

// Web has no Mapbox WebView; list the busiest cells so the flow stays testable.
export default function DemandHeatmapMap({ cells, bands, drivers, onSelectCell }: DemandHeatmapMapProps) {
  return (
    <View style={styles.container}>
      <Ionicons name="map-outline" size={28} color={DriverColors.muted} />
      <Text style={styles.title}>Bản đồ có trên ứng dụng di động</Text>
      <View style={styles.driverRow}>
        <View style={styles.truck}>
          <MaterialCommunityIcons name="truck" size={12} color="#fff" />
        </View>
        <Text style={styles.driverText}>{drivers.length} tài xế khác đang online quanh bạn</Text>
      </View>
      <ScrollView style={styles.list}>
        {cells.map((cell) => (
          <PressableScale
            key={`${cell.lat},${cell.lng}`}
            style={styles.row}
            onPress={() => onSelectCell(cell)}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: bandColor(bandIndexOf(cell.orders, bands), bands.length) },
              ]}
            />
            <Text style={styles.rowText}>
              {cell.lat.toFixed(3)}, {cell.lng.toFixed(3)}
            </Text>
            <Text style={styles.rowLevel}>
              {cell.orders} đơn · {cell.drivers} tài xế
            </Text>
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
  driverRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  truck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DRIVER_ICON_COLOR,
  },
  driverText: { color: DriverColors.body, fontSize: 13, fontWeight: '600' },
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
  dot: { width: 12, height: 12, borderRadius: 3, marginRight: 10 },
  rowText: { flex: 1, color: DriverColors.heading, fontSize: 13, fontWeight: '600' },
  rowLevel: { color: DriverColors.body, fontSize: 12, fontWeight: '700' },
});
