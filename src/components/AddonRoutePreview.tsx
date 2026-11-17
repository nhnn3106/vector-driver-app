import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { ManifestAddonOfferMetrics, ManifestAddonOfferStop, ManifestStop } from '../types';
import { DriverColors, DriverRadii } from '../constants/driver-theme';
import { diffRoute } from '../utils/routeDiff';

interface AddonRoutePreviewProps {
  currentStops?: ManifestStop[] | null;
  proposedStops: ManifestAddonOfferStop[];
  metrics?: ManifestAddonOfferMetrics;
}

const COLLAPSED_COUNT = 5;

/**
 * Lộ trình mới nếu tài xế nhận đơn ghép: thứ tự các điểm dừng còn lại, stop nào
 * mới, stop nào bị dời, và điểm đang đi tới có đổi hay không.
 */
export function AddonRoutePreview({ currentStops, proposedStops, metrics }: AddonRoutePreviewProps) {
  const [expanded, setExpanded] = useState(false);
  const diff = useMemo(() => diffRoute(currentStops, proposedStops), [currentStops, proposedStops]);

  if (diff.stops.length === 0) return null;

  const firstStopChanged = metrics?.firstStopChanged ?? diff.firstStopChanged;
  const reordered = metrics?.reordered ?? diff.reordered;
  const maxDelay = metrics?.maxOldDeliveryDelayMin ?? 0;
  const visible = expanded ? diff.stops : diff.stops.slice(0, COLLAPSED_COUNT);
  const hidden = diff.stops.length - visible.length;

  const currentTarget = (currentStops || [])
    .filter((stop) => ['PENDING', 'IN_PROGRESS', 'ARRIVED'].includes(stop.status))
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder)[0];
  const newFirst = diff.stops[0]?.stop;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.heading}>Lộ trình mới ({diff.stops.length} điểm dừng còn lại)</Text>

      {firstStopChanged && newFirst && (
        <View style={styles.warning}>
          <Text style={styles.warningTitle}>Điểm đang đi tới sẽ đổi</Text>
          <Text style={styles.warningText}>
            {currentTarget?.address ? `Từ: ${currentTarget.address}\n` : ''}
            Sang: {newFirst.address || 'Điểm dừng mới'}
          </Text>
        </View>
      )}
      {!firstStopChanged && reordered && (
        <Text style={styles.reorderNote}>Thứ tự một số điểm dừng cũ sẽ thay đổi.</Text>
      )}
      {maxDelay > 0 && (
        <Text style={styles.delayNote}>Đơn đang giao trễ thêm tối đa {maxDelay.toFixed(1)} phút.</Text>
      )}

      {visible.map(({ stop, change, oldPosition, newPosition }) => {
        const isPickup = stop.type === 'PICKUP';
        return (
          <View key={`${stop.stopId ?? 'new'}-${newPosition}`} style={styles.row}>
            <View style={[styles.badge, isPickup ? styles.badgePickup : styles.badgeDelivery]}>
              <Text style={styles.badgeText}>{newPosition}</Text>
            </View>
            <View style={styles.rowBody}>
              <View style={styles.rowTop}>
                <Text style={[styles.type, isPickup ? styles.typePickup : styles.typeDelivery]}>
                  {isPickup ? 'LẤY' : stop.type === 'RETURN' ? 'HOÀN' : 'GIAO'}
                  {stop.orderCode ? ` · ${stop.orderCode}` : ''}
                </Text>
                {change === 'NEW' && (
                  <View style={[styles.tag, styles.tagNew]}>
                    <Text style={[styles.tagText, styles.tagNewText]}>MỚI</Text>
                  </View>
                )}
                {change === 'MOVED' && (
                  <View style={[styles.tag, styles.tagMoved]}>
                    <Text style={[styles.tagText, styles.tagMovedText]}>
                      ĐỔI THỨ TỰ #{oldPosition} → #{newPosition}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.address} numberOfLines={1}>
                {stop.address || 'Địa chỉ điểm dừng'}
              </Text>
              {stop.type === 'DELIVERY' && Number(stop.delayMin) >= 0.1 && (
                <Text style={styles.delay}>Trễ thêm {Number(stop.delayMin).toFixed(1)} phút</Text>
              )}
            </View>
          </View>
        );
      })}

      {(hidden > 0 || expanded) && diff.stops.length > COLLAPSED_COUNT && (
        <PressableScale onPress={() => setExpanded((value) => !value)} style={styles.toggle}>
          <Text style={styles.toggleText}>{expanded ? 'Thu gọn' : `Xem tất cả (+${hidden})`}</Text>
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 10,
    padding: 12,
    borderRadius: DriverRadii.small,
    backgroundColor: DriverColors.surface,
    borderWidth: 1,
    borderColor: DriverColors.border,
  },
  heading: {
    fontSize: 11,
    fontWeight: '800',
    color: DriverColors.body,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  warning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  warningTitle: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  warningText: { fontSize: 12, color: '#92400E', marginTop: 4, lineHeight: 17 },
  reorderNote: { fontSize: 12, color: '#92400E', marginBottom: 6 },
  delayNote: { fontSize: 12, color: DriverColors.body, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 5 },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    marginTop: 1,
  },
  badgePickup: { backgroundColor: '#10B981' },
  badgeDelivery: { backgroundColor: '#F97316' },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  rowBody: { flex: 1 },
  rowTop: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  type: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  typePickup: { color: '#059669' },
  typeDelivery: { color: '#EA580C' },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, borderWidth: 1 },
  tagText: { fontSize: 9, fontWeight: '800' },
  tagNew: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  tagNewText: { color: '#047857' },
  tagMoved: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  tagMovedText: { color: '#B45309' },
  address: { fontSize: 12, color: DriverColors.heading, marginTop: 1 },
  delay: { fontSize: 11, color: '#B45309', marginTop: 1 },
  toggle: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  toggleText: { fontSize: 12, fontWeight: '700', color: DriverColors.primary },
});
