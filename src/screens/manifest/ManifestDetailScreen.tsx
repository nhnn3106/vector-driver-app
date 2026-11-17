import { SafeAreaView } from 'react-native-safe-area-context';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { useTaskStore } from '../../store/useTaskStore';
import { StopCard } from '../../components/StopCard';
import { ratingApi } from '../../api/ratingApi';
import { DriverRatingReceived } from '../../types';
import { ManifestStop } from '../../types';

interface StopGroup {
  key: string;
  stopType: ManifestStop['stopType'];
  address: string | null;
  stops: ManifestStop[];
  shipmentUnitCount: number;
}

const getStopGroupKey = (stop: ManifestStop) => {
  const hasCoordinates = Number.isFinite(stop.lat) && Number.isFinite(stop.lng);
  const location = hasCoordinates
    ? `${Number(stop.lat).toFixed(5)}:${Number(stop.lng).toFixed(5)}`
    : stop.address?.trim().toLocaleLowerCase('vi-VN') || stop.id;
  return `${stop.stopType}:${location}`;
};

const groupStopsByLocation = (stops: ManifestStop[]): StopGroup[] => {
  const groups = new Map<string, ManifestStop[]>();
  for (const stop of stops) {
    const key = getStopGroupKey(stop);
    const group = groups.get(key) || [];
    group.push(stop);
    groups.set(key, group);
  }

  return [...groups.entries()].map(([key, groupStops]) => {
    const shipmentUnitIds = new Set(groupStops.flatMap((stop) => stop.shipmentUnitIds || []));
    return {
      key,
      stopType: groupStops[0].stopType,
      address: groupStops[0].address,
      stops: groupStops,
      shipmentUnitCount: shipmentUnitIds.size || groupStops.length,
    };
  });
};

export const ManifestDetailScreen = ({ route, navigation }: any) => {
  const { activeManifest, manifests, currentStop, recentlyChangedStops } = useTaskStore();
  const [expandedGroupKeys, setExpandedGroupKeys] = React.useState<Set<string>>(new Set());

  // Mở từ Lịch sử thì route mang manifestId của một chuyến cũ — phải hiện đúng
  // chuyến đó, không phải chuyến đang chạy (trước đây luôn lấy activeManifest
  // nên chuyến đã xong hiện "0 điểm dừng"). Không có id thì là chuyến đang chạy.
  const requestedManifestId: string | undefined = route?.params?.manifestId;
  const manifest =
    (requestedManifestId && requestedManifestId !== activeManifest?.id
      ? manifests.find((item) => item.id === requestedManifestId)
      : null) || activeManifest;
  const isActiveManifest = !!manifest && manifest.id === activeManifest?.id;

  const stops = manifest?.stops
    ? [...manifest.stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder)
    : [];
  const stopGroups = groupStopsByLocation(stops);

  // Đánh giá doanh nghiệp cho các đơn đã giao xong trên chuyến này.
  const [ratingsByOrderId, setRatingsByOrderId] = React.useState<Record<string, DriverRatingReceived>>({});
  const deliveredOrderIdsKey = [...new Set(
    stops
      .filter((stop) => stop.stopType === 'DELIVERY' && ['COMPLETED', 'SUCCESS'].includes(stop.status as string))
      .map((stop) => stop.orderId),
  )].join('|');
  React.useEffect(() => {
    if (!deliveredOrderIdsKey) return;
    let isCurrent = true;
    ratingApi
      .getMyRatings(deliveredOrderIdsKey.split('|'))
      .then((ratings) => {
        if (isCurrent) setRatingsByOrderId(Object.fromEntries(ratings.map((rating) => [rating.orderId, rating])));
      })
      .catch((error) => console.warn('[ManifestDetail] Could not load ratings:', error));
    return () => {
      isCurrent = false;
    };
  }, [deliveredOrderIdsKey]);

  const handleStopPress = (stop: ManifestStop) => {
    navigation.navigate('StopDetail', { stop });
  };

  const toggleStopGroup = (group: StopGroup) => {
    if (group.stops.length === 1) {
      handleStopPress(group.stops[0]);
      return;
    }
    setExpandedGroupKeys((current) => {
      const next = new Set(current);
      if (next.has(group.key)) next.delete(group.key);
      else next.add(group.key);
      return next;
    });
  };

  const getStopTypeLabel = (stopType: ManifestStop['stopType']) => {
    if (stopType === 'DELIVERY') return 'Điểm giao hàng';
    if (stopType === 'RETURN') return 'Điểm hoàn hàng';
    return 'Điểm lấy hàng';
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header Info */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </PressableScale>
          <View>
            <Text style={styles.title}>{manifest?.manifestCode || 'Chi tiết chuyến'}</Text>
            <Text style={styles.subtitle}>
              Lộ trình tuần tự tối ưu bởi AI ({stopGroups.length} điểm dừng)
            </Text>
          </View>
        </View>

        {/* Legend */}
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.legendText}>Lấy hàng</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#F97316' }]} />
            <Text style={styles.legendText}>Giao hàng</Text>
          </View>
        </View>
      </View>

      {/* Stops List */}
      <FlatList
        data={stopGroups}
        keyExtractor={(item) => item.key}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const isCurrentGroup = isActiveManifest && item.stops.some((stop) => stop.id === currentStop?.id);
          const isExpanded = item.stops.length === 1 || isCurrentGroup || expandedGroupKeys.has(item.key);
          return (
            <View style={[styles.stopGroup, isCurrentGroup && styles.stopGroupCurrent]}>
              <PressableScale
                style={styles.stopGroupHeader}
                activeOpacity={0.8}
                onPress={() => toggleStopGroup(item)}
              >
                <View style={styles.stopGroupTitleBlock}>
                  <Text style={styles.stopGroupType}>{getStopTypeLabel(item.stopType)}</Text>
                  <Text style={styles.stopGroupAddress} numberOfLines={1}>
                    {item.address || 'Địa chỉ điểm dừng'}
                  </Text>
                  <Text style={styles.stopGroupMetrics}>
                    {item.shipmentUnitCount} kiện
                  </Text>
                </View>
                {item.stops.length > 1 && (
                  <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={20} color="#64748B" />
                )}
              </PressableScale>
              {isExpanded && (
                <View style={styles.stopGroupChildren}>
                  {item.stops.map((stop) => (
                    <StopCard
                      key={stop.id}
                      stop={stop}
                      isCurrent={isActiveManifest && currentStop?.id === stop.id}
                      changeBadge={isActiveManifest ? recentlyChangedStops[stop.id] : undefined}
                      onPress={() => handleStopPress(stop)}
                      rating={stop.stopType === 'DELIVERY' ? ratingsByOrderId[stop.orderId] : undefined}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Chưa có danh sách điểm dừng nào.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  list: {
    padding: 16,
    gap: 12,
  },
  stopGroup: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  stopGroupCurrent: {
    borderColor: '#2563EB',
  },
  stopGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 14,
  },
  stopGroupTitleBlock: {
    flex: 1,
    gap: 3,
  },
  stopGroupType: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  stopGroupAddress: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  stopGroupMetrics: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },
  stopGroupChildren: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 8,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  empty: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#94A3B8',
  },
});
