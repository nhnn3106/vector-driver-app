import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { DriverColors } from '../constants/driver-theme';
import type { RouteMapProps } from './RouteMap.types';

const formatCoordinate = (value: number | null | undefined) =>
  typeof value === 'number' ? value.toFixed(5) : '--';

export default function RouteMap({ location, currentStop, routeCoords, isPickup }: RouteMapProps) {
  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, isPickup ? styles.pickupIcon : styles.deliveryIcon]}>
        <Ionicons name="map-outline" size={32} color="#FFFFFF" />
      </View>
      <Text style={styles.title}>Bản đồ dẫn đường có trên ứng dụng di động</Text>
      <Text style={styles.description}>
        Bạn vẫn có thể theo dõi điểm dừng và xác nhận giao nhận khi kiểm thử trên Web.
      </Text>

      <View style={styles.coordinateRow}>
        <View style={styles.coordinateItem}>
          <Text style={styles.coordinateLabel}>Vị trí tài xế</Text>
          <Text style={styles.coordinateValue}>
            {formatCoordinate(location?.latitude)}, {formatCoordinate(location?.longitude)}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.coordinateItem}>
          <Text style={styles.coordinateLabel}>Điểm dừng</Text>
          <Text style={styles.coordinateValue}>
            {formatCoordinate(currentStop.lat)}, {formatCoordinate(currentStop.lng)}
          </Text>
        </View>
      </View>

      {routeCoords.length > 0 && <Text style={styles.routeReady}>Đã tải tuyến đường</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: DriverColors.background,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  pickupIcon: {
    backgroundColor: '#10B981',
  },
  deliveryIcon: {
    backgroundColor: DriverColors.primary,
  },
  title: {
    maxWidth: 340,
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    textAlign: 'center',
  },
  description: {
    maxWidth: 360,
    marginTop: 10,
    color: '#475569',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  coordinateRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 420,
    marginTop: 28,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  coordinateItem: {
    flex: 1,
  },
  coordinateLabel: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  coordinateValue: {
    marginTop: 5,
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '700',
  },
  divider: {
    width: 1,
    marginHorizontal: 12,
    backgroundColor: '#E2E8F0',
  },
  routeReady: {
    marginTop: 16,
    color: '#00D26A',
    fontSize: 13,
    fontWeight: '700',
  },
});
