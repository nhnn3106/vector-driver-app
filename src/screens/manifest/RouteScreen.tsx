import React, { useCallback, useEffect, useState, useRef } from 'react';
import { Alert, StyleSheet, View, Text, Platform, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTaskStore } from '../../store/useTaskStore';
import { useAuthStore } from '../../store/useAuthStore';
import { routingApi } from '../../api/routingApi';
import { refreshForegroundLocation } from '../../services/locationService';
import { DriverColors } from '../../constants/driver-theme';
import RouteMap from '../../components/RouteMap';
import type { UpcomingStopMarker } from '../../components/RouteMap.types';
import { dispatchApi } from '../../api/dispatchApi';
import { ArrivalExceptionRequest } from '../../types';
import { ArrivalExceptionModal } from './ArrivalExceptionModal';
import { startOrderCall } from '../../call/useCallStore';

export default function RouteScreen({ navigation }: any) {
  const {
    currentStop,
    location,
    updateStopStatus,
    routeInfo,
    setRouteInfo,
    fetchDriverManifests,
    activeManifest,
    recentlyChangedStops,
  } = useTaskStore();
  const driverId = useAuthStore((state) => state.driver?.id);

  // RouteScreen unmount hẳn mỗi khi rời trang (native-stack), nên khởi tạo từ
  // routeInfo trong store (nếu còn đúng chặng hiện tại) thay vì luôn bắt đầu
  // từ 0 — tránh hiện "--" trong lúc chờ gọi lại OSRM sau khi quay lại trang.
  const cachedForCurrentStop = currentStop && routeInfo?.stopId === currentStop.id ? routeInfo : null;

  const [routeCoords, setRouteCoords] = useState<{ latitude: number; longitude: number }[]>(
    cachedForCurrentStop?.coords ?? []
  );
  const [distance, setDistance] = useState<number>(cachedForCurrentStop?.distanceKm ?? 0);
  const [duration, setDuration] = useState<number>(cachedForCurrentStop?.durationMin ?? 0);
  const [isRouting, setIsRouting] = useState(false);
  const [isConfirmingArrival, setIsConfirmingArrival] = useState(false);
  const [routeRefreshVersion, setRouteRefreshVersion] = useState(0);

  const lastFetchedCoords = useRef<{ lat: number; lng: number } | null>(null);
  const lastFetchedStopId = useRef<string | null>(cachedForCurrentStop ? currentStop!.id : null);
  const routeTargetStopId = useRef<string | null>(null);
  const lastRouteRefreshVersion = useRef(routeRefreshVersion);
  const routeRequestVersion = useRef(0);

  const [isOutsideGeofence, setIsOutsideGeofence] = useState(false);
  const [activeException, setActiveException] = useState<ArrivalExceptionRequest | null>(null);
  const [isExceptionModalVisible, setIsExceptionModalVisible] = useState(false);
  const [isRequestingException, setIsRequestingException] = useState(false);

  useEffect(() => {
    if (currentStop) {
      dispatchApi.getActiveArrivalException(currentStop.id)
        .then(req => {
          setActiveException(req || null);
          if (req?.status && req.status !== 'REJECTED' && req.status !== 'SUPERSEDED' as any) {
            setIsOutsideGeofence(true);
          }
        })
        .catch(console.warn);
    }
  }, [currentStop?.id]);

  // Route is a native-stack screen while Home is a persistent bottom tab. A
  // focus refresh makes every entry path (Home, Wallet, History, Profile...)
  // converge on the same current stop and a fresh foreground GPS fix.
  useFocusEffect(
    useCallback(() => {
      setRouteRefreshVersion((version) => version + 1);
      if (driverId) {
        void fetchDriverManifests(driverId, true);
      }
      void refreshForegroundLocation();
    }, [driverId, fetchDriverManifests]),
  );

  // Helper to calculate distance
  const getDistanceFromLatLonInMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3; // meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Fetch route when current stop changes
  useEffect(() => {
    if (!currentStop || currentStop.lat == null || currentStop.lng == null) {
      routeRequestVersion.current += 1;
      routeTargetStopId.current = null;
      setRouteCoords([]);
      setDistance(0);
      setDuration(0);
      return;
    }

    routeTargetStopId.current = currentStop.id;
    if (!location) return;

    if (lastRouteRefreshVersion.current !== routeRefreshVersion) {
      lastRouteRefreshVersion.current = routeRefreshVersion;
      lastFetchedCoords.current = null;
      lastFetchedStopId.current = null;
    }

    // Destination changed (e.g. advanced to the next stop) — always refetch,
    // regardless of how far the driver has physically moved since the last fetch.
    if (lastFetchedStopId.current !== currentStop.id) {
      lastFetchedCoords.current = null;
      setRouteCoords([]);
      setDistance(0);
      setDuration(0);
    }

    // Only refetch if we haven't fetched yet for this stop, or if we moved > 50 meters
    if (lastFetchedCoords.current) {
      const dist = getDistanceFromLatLonInMeters(
        location.latitude,
        location.longitude,
        lastFetchedCoords.current.lat,
        lastFetchedCoords.current.lng
      );
      if (dist < 50) return; // Too close to last fetched location
    }
    
    const fetchRoute = async () => {
      const requestVersion = ++routeRequestVersion.current;
      try {
        setIsRouting(true);
        const result = await routingApi.getRoute(
          { lat: location.latitude, lng: location.longitude },
          { lat: currentStop.lat!, lng: currentStop.lng! }
        );
        
        if (
          routeTargetStopId.current !== currentStop.id ||
          routeRequestVersion.current !== requestVersion
        ) return;

        if (result.coordinates.length > 0) {
          setRouteCoords(result.coordinates);
          setDistance(result.distance);
          setDuration(result.duration);

          lastFetchedCoords.current = {
            lat: location.latitude,
            lng: location.longitude
          };
          lastFetchedStopId.current = currentStop.id;

          // Ghi vào store toàn cục để nếu tài xế rời trang (unmount) rồi quay
          // lại, số km/phút hiện ra ngay lập tức thay vì "--" trong lúc chờ
          // gọi lại OSRM.
          setRouteInfo({
            stopId: currentStop.id,
            distanceKm: result.distance,
            durationMin: result.duration,
            coords: result.coordinates,
          });
        }
      } catch (e: any) {
        console.warn('Cannot fetch route:', e.message);
      } finally {
        if (
          routeTargetStopId.current === currentStop.id &&
          routeRequestVersion.current === requestVersion
        ) {
          setIsRouting(false);
        }
      }
    };
    
    fetchRoute();
  }, [
    currentStop?.id,
    currentStop?.lat,
    currentStop?.lng,
    location?.latitude,
    location?.longitude,
    routeRefreshVersion,
  ]);

  // Calculate dynamic route coords that trim the passed points
  const displayRouteCoords = React.useMemo(() => {
    if (!location || routeCoords.length === 0) return routeCoords;
    
    // Find closest point on route to current location
    let minIdx = 0;
    let minDist = Infinity;
    
    routeCoords.forEach((coord, idx) => {
      const d = getDistanceFromLatLonInMeters(location.latitude, location.longitude, coord.latitude, coord.longitude);
      if (d < minDist) {
        minDist = d;
        minIdx = idx;
      }
    });
    
    // Slice from closest point to end, and prepend current location for smooth connection
    return [
      { latitude: location.latitude, longitude: location.longitude },
      ...routeCoords.slice(minIdx)
    ];
  }, [location?.latitude, location?.longitude, routeCoords]);

  // Các điểm dừng còn lại sau điểm hiện tại, theo đúng thứ tự tuyến: để tài xế
  // thấy cả hành trình (đơn ghép, điểm mới/bị dời), không chỉ điểm kế tiếp.
  const openStops = React.useMemo(
    () =>
      [...(activeManifest?.stops ?? [])]
        .filter((stop) => ['PENDING', 'IN_PROGRESS', 'ARRIVED'].includes(stop.status))
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder),
    [activeManifest?.stops],
  );
  const upcomingStops = React.useMemo(
    () => openStops.filter((stop) => stop.id !== currentStop?.id),
    [openStops, currentStop?.id],
  );
  const upcomingMarkers: UpcomingStopMarker[] = React.useMemo(
    () =>
      upcomingStops
        .filter((stop) => stop.lat != null && stop.lng != null)
        .map((stop) => ({
          lat: stop.lat as number,
          lng: stop.lng as number,
          sequence: stop.sequenceOrder,
          type: stop.stopType,
          change: recentlyChangedStops[stop.id],
        })),
    [upcomingStops, recentlyChangedStops],
  );

  const distanceToStop = React.useMemo(() => {
    if (!currentStop || !location || !currentStop.lat || !currentStop.lng) return null;
    return getDistanceFromLatLonInMeters(location.latitude, location.longitude, currentStop.lat, currentStop.lng);
  }, [location, currentStop?.lat, currentStop?.lng]);

  if (!currentStop) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyContainer}>
          <Ionicons name="map-outline" size={64} color="#CBD5E1" />
          <Text style={styles.emptyText}>Chưa có lộ trình nào đang diễn ra.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isPickup = currentStop.stopType === 'PICKUP';
  const isReturn = currentStop.stopType === 'RETURN';
  const hasArrived = currentStop.status === 'ARRIVED';

  const handleConfirmArrival = async () => {
    setIsConfirmingArrival(true);
    try {
      await updateStopStatus(currentStop.id, 'ARRIVED', { notes: 'Driver confirmed arrival at the stop.' });
      navigation.navigate('ProofOfDelivery', { stop: { ...currentStop, status: 'ARRIVED' } });
      setIsOutsideGeofence(false);
    } catch (error: any) {
      if (error.code === 'OUTSIDE_ARRIVAL_GEOFENCE') {
        setIsOutsideGeofence(true);
      }
      Alert.alert('Không thể xác nhận', error.message || 'Vui lòng thử lại khi kết nối ổn định.');
    } finally {
      setIsConfirmingArrival(false);
    }
  };

  return (
    <View style={styles.container}>
      <RouteMap
        location={location}
        currentStop={currentStop}
        routeCoords={displayRouteCoords}
        isPickup={isPickup}
        upcomingStops={upcomingMarkers}
      />

      {/* Back Button */}
      <SafeAreaView style={styles.backButtonContainer} pointerEvents="box-none">
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
      </SafeAreaView>

      {/* Info Panel Overlaid on Map */}
      <SafeAreaView style={styles.overlayContainer} pointerEvents="box-none">
        <View style={styles.infoPanel}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, isPickup ? styles.pickupBadge : styles.deliveryBadge]}>
              <Text style={styles.badgeText}>{isPickup ? 'ĐANG ĐẾN ĐIỂM LẤY HÀNG' : isReturn ? 'ĐANG ĐẾN ĐIỂM HOÀN HÀNG' : 'ĐANG ĐẾN ĐIỂM GIAO'}</Text>
            </View>
            <Text style={styles.sequenceText}>Trạm #{currentStop.sequenceOrder}</Text>
          </View>
          
          <Text style={styles.addressText} numberOfLines={2}>
            {currentStop.address}
          </Text>

          {upcomingStops.length > 0 && (
            <Text style={styles.nextStopText} numberOfLines={1}>
              Tiếp theo: Trạm #{upcomingStops[0].sequenceOrder} (
              {upcomingStops[0].stopType === 'PICKUP' ? 'lấy' : upcomingStops[0].stopType === 'RETURN' ? 'hoàn' : 'giao'})
              {upcomingStops.length > 1 ? ` · còn ${upcomingStops.length - 1} điểm dừng nữa` : ''}
            </Text>
          )}
          
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Ionicons name="time-outline" size={16} color="#64748B" />
              <Text style={styles.metricText}>
                {duration > 0 ? `${Math.ceil(duration)} phút` : '--'}
              </Text>
            </View>
            <View style={styles.metricItem}>
              <Ionicons name="navigate-outline" size={16} color="#64748B" />
              <Text style={styles.metricText}>
                {distance > 0 ? `${distance.toFixed(1)} km` : '--'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() =>
                navigation.navigate('Chat', { orderId: currentStop.orderId, orderCode: currentStop.orderCode })
              }
            >
              <Ionicons name="chatbubble-ellipses-outline" size={16} color={DriverColors.primary} />
              <Text style={styles.chatButtonText}>Nhắn tin</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.callButton}
              onPress={() => startOrderCall(currentStop.orderId, currentStop.orderCode)}
              accessibilityLabel="Gọi thoại cho doanh nghiệp"
            >
              <Ionicons name="call" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          
          {/* Action Button */}
          {distanceToStop !== null && distanceToStop < 20 && (
            <TouchableOpacity 
              style={[
                styles.actionButton,
                isPickup ? styles.pickupAction : styles.deliveryAction,
                isConfirmingArrival && styles.actionButtonDisabled,
              ]}
              onPress={hasArrived ? () => navigation.navigate('ProofOfDelivery', { stop: currentStop }) : handleConfirmArrival}
              disabled={isConfirmingArrival}
            >
              <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
              <Text style={styles.actionButtonText}>
                {hasArrived
                  ? (isPickup ? 'Chụp Bằng Chứng Lấy Hàng' : 'Chụp Bằng Chứng Giao Hàng')
                  : (isPickup ? 'Xác Nhận Đã Đến Điểm Lấy' : 'Xác Nhận Đã Đến Điểm Giao')}
              </Text>
            </TouchableOpacity>
          )}

          {isOutsideGeofence && !hasArrived && (
            <View style={styles.exceptionContainer}>
              {activeException?.status === 'PENDING' && (
                <Text style={styles.exceptionStatusText}>Đang chờ điều phối viên xem xét</Text>
              )}
              {activeException?.status === 'APPROVED' && (
                <Text style={styles.exceptionStatusText}>Đã được chấp thuận. Hãy thử xác nhận Đã đến lại.</Text>
              )}
              {activeException?.status === 'REJECTED' && (
                <Text style={styles.exceptionStatusText}>Từ chối: {activeException.decisionNote || ''}</Text>
              )}
              {(activeException?.status as any) === 'SUPERSEDED' && (
                <Text style={styles.exceptionStatusText}>Yêu cầu không còn hợp lệ.</Text>
              )}
              
              {(!activeException || activeException.status === 'REJECTED' || (activeException.status as any) === 'SUPERSEDED') && (
                <TouchableOpacity style={styles.exceptionButton} onPress={() => setIsExceptionModalVisible(true)}>
                  <Text style={styles.exceptionButtonText}>Yêu cầu ngoại lệ vị trí</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </SafeAreaView>

      <ArrivalExceptionModal
        visible={isExceptionModalVisible}
        onClose={() => setIsExceptionModalVisible(false)}
        isLoading={isRequestingException}
        onSubmit={async (reason, note) => {
          setIsRequestingException(true);
          try {
            const req = await dispatchApi.requestArrivalException(currentStop.id, reason, note);
            setActiveException(req);
            setIsExceptionModalVisible(false);
            Alert.alert('Thành công', 'Yêu cầu ngoại lệ đã được gửi.');
          } catch (error: any) {
            Alert.alert('Lỗi', error.response?.data?.message || error.message || 'Không thể gửi yêu cầu.');
          } finally {
            setIsRequestingException(false);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DriverColors.background,
  },
  safeArea: {
    flex: 1,
    backgroundColor: DriverColors.surface,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 16,
    color: '#64748B',
    fontSize: 15,
    fontWeight: '600',
  },
  overlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    padding: 16,
  },
  infoPanel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
    marginBottom: Platform.OS === 'ios' ? 80 : 90,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pickupBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  deliveryBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  sequenceText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  nextStopText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: -6,
    marginBottom: 10,
  },
  addressText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
    lineHeight: 22,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  metricItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  metricText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  chatButton: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: DriverColors.primary,
  },
  callButton: {
    marginLeft: 8,
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: DriverColors.primary,
  },
  backButtonContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    padding: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 16,
    gap: 8,
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  pickupAction: {
    backgroundColor: '#10B981',
  },
  deliveryAction: {
    backgroundColor: '#F97316',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  exceptionContainer: {
    marginTop: 16,
    padding: 12,
    backgroundColor: '#FEF2F2',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  exceptionStatusText: {
    color: '#991B1B',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  exceptionButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  exceptionButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
