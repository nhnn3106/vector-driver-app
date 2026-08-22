import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';
import { DemoOrder } from '../types';

interface OrderCardProps {
  order: DemoOrder;
  onPress: () => void;
}

const numberFormatter = new Intl.NumberFormat('vi-VN');

export function OrderCard({ order, onPress }: OrderCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Xem đơn ${order.id}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.priorityRow}>
        <View style={styles.distanceGroup}>
          <Ionicons name="navigate-outline" size={17} color={DriverColors.background} />
          <Text style={styles.priorityText}>~{order.distanceToPickupKm.toFixed(1)} km · Nhận đơn ngay</Text>
        </View>
        <Text style={styles.updatedLabel}>{order.updatedLabel}</Text>
      </View>

      <View style={styles.metaRow}>
        <View style={styles.tag}>
          <Ionicons name={order.service === 'Giao hàng' ? 'cube-outline' : 'person-outline'} size={15} color={DriverColors.body} />
          <Text style={styles.tagText}>{order.service}</Text>
        </View>
        <View style={styles.tag}>
          <Ionicons name="car-outline" size={15} color={DriverColors.body} />
          <Text style={styles.tagText}>{order.vehicle}</Text>
        </View>
      </View>

      <View style={styles.route}>
        <View style={styles.routeMarkers}>
          <View style={styles.pickupDot} />
          <View style={styles.routeLine} />
          <View style={styles.dropoffDot} />
        </View>
        <View style={styles.addresses}>
          <Text numberOfLines={1} style={styles.address}>{order.pickupAddress}</Text>
          <Text numberOfLines={1} style={[styles.address, styles.dropoffAddress]}>{order.dropoffAddress}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View>
          <Text style={styles.tripDistance}>Chuyến {order.tripDistanceKm.toFixed(1)} km</Text>
          <Text style={styles.recipient}>Người nhận: {order.recipientName}</Text>
        </View>
        <View style={styles.payoutGroup}>
          <Text style={styles.payoutLabel}>Thu nhập</Text>
          <Text style={styles.payout}>{numberFormatter.format(order.payoutVnd)} đ</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: DriverColors.border,
    borderRadius: DriverRadii.medium,
    backgroundColor: DriverColors.background,
    ...DriverShadow,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  priorityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: DriverColors.primary,
  },
  distanceGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  priorityText: {
    marginLeft: 8,
    color: DriverColors.background,
    fontSize: 16,
    fontWeight: '800',
  },
  updatedLabel: {
    marginLeft: 12,
    color: DriverColors.background,
    fontSize: 12,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.surface,
  },
  tagText: {
    marginLeft: 5,
    color: DriverColors.body,
    fontSize: 13,
    fontWeight: '700',
  },
  route: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
  },
  routeMarkers: {
    alignItems: 'center',
    width: 20,
    marginRight: 10,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderWidth: 3,
    borderColor: DriverColors.primary,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.background,
  },
  routeLine: {
    width: 2,
    height: 28,
    marginVertical: 5,
    backgroundColor: DriverColors.border,
  },
  dropoffDot: {
    width: 12,
    height: 12,
    borderRadius: DriverRadii.pill,
    backgroundColor: DriverColors.success,
  },
  addresses: {
    flex: 1,
    justifyContent: 'space-between',
  },
  address: {
    color: DriverColors.heading,
    fontSize: 15,
    fontWeight: '700',
  },
  dropoffAddress: {
    marginTop: 22,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: DriverColors.border,
  },
  tripDistance: {
    color: DriverColors.body,
    fontSize: 14,
    fontWeight: '700',
  },
  recipient: {
    marginTop: 4,
    color: DriverColors.muted,
    fontSize: 13,
  },
  payoutGroup: {
    alignItems: 'flex-end',
  },
  payoutLabel: {
    marginBottom: 3,
    color: DriverColors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  payout: {
    color: DriverColors.primary,
    fontSize: 20,
    fontWeight: '800',
  },
});
