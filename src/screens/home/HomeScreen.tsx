import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Reveal } from '@/components/motion/Reveal';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { StatusToggle } from '../../components/StatusToggle';
import { IncidentSupportCard } from '../../components/IncidentSupportCard';
import { PhoneVerificationBanner } from '../../components/PhoneVerificationBanner';
import { usePhoneVerificationStatus } from '../../hooks/usePhoneVerificationStatus';
import { StopCard } from '../../components/StopCard';
import { WalletWidget } from '../../components/WalletWidget';
import { NotificationBell } from '../../components/NotificationBell';
import { DriverColors } from '../../constants/driver-theme';
import { useOutboxStore } from '../../outbox/outboxStore';
import { CONFIG } from '../../constants/config';
import { dispatchSocketService } from '../../services/DispatchSocketService';

// Có socket thì chuyến mới/đổi tuyến tới qua sự kiện; hỏi lại server chỉ để dự phòng
// sự kiện bị lỡ. Mất socket thì hỏi dày như trước (kiểm thử tải 11/11/2026: 200 tài
// xế hỏi GET /manifests mỗi 10 s, mỗi lần 2 request, là tải lớn nhất của dispatcher).
const POLL_TICK_MS = 10_000;
const POLL_WHEN_SOCKET_CONNECTED_MS = 60_000;
const SOCKET_REFRESH_DEBOUNCE_MS = 500;

export const HomeScreen = ({ navigation }: any) => {
  const { driver, vehicle, driverStatus, setDriverStatus, refreshDriverStatus, backgroundLocationDenied } = useAuthStore();
  const { phoneVerified } = usePhoneVerificationStatus();
  const {
    activeManifest,
    currentStop,
    isLoading,
    fetchDriverManifests,
    recoverPendingOffers,
    recentlyChangedStops,
  } = useTaskStore();
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount);
  const outboxRecords = useOutboxStore((state) => state.records);
  const ownOutbox = outboxRecords.filter((item) => item.userId === driver?.userId && item.driverId === driver?.id);
  const waitingSync = ownOutbox.filter((item) => ['PENDING', 'PROCESSING', 'RETRY_WAIT'].includes(item.state)).length;
  const needsAttention = ownOutbox.filter((item) => ['FAILED', 'NEEDS_USER_ACTION'].includes(item.state)).length;
  const missingPhoto = ownOutbox.some((item) => item.state === 'NEEDS_USER_ACTION' &&
    item.operationType === 'POD' && !item.uploadedEvidenceUrl && item.lastError?.includes('Evidence photo'));

  // Bottom-tab screens remain mounted while the driver visits other pages.
  // Refresh on focus instead of relying on mount, and keep polling while this
  // tab is visible for both AVAILABLE (new offers) and BUSY (active route)
  // drivers.
  useFocusEffect(
    useCallback(() => {
      if (!driver?.id) return;

      let lastRefreshAt = 0;
      const refresh = () => {
        lastRefreshAt = Date.now();
        void fetchDriverManifests(driver.id, true);
        // Offer có thể được tạo lúc socket đang rớt; nạp lại để không bỏ lỡ.
        void recoverPendingOffers(driver.id);
      };
      refresh();

      // Sự kiện socket về chuyến/đơn ghép đã có kết cục, hoặc vừa nối lại socket
      // (sự kiện lúc rớt không phát lại): nạp lại ngay, gộp các sự kiện dồn dập.
      let debounceId: ReturnType<typeof setTimeout> | null = null;
      const refreshSoon = () => {
        if (debounceId) clearTimeout(debounceId);
        debounceId = setTimeout(refresh, SOCKET_REFRESH_DEBOUNCE_MS);
      };
      const unsubscribers = [
        dispatchSocketService.onManifestOfferResolved(refreshSoon),
        dispatchSocketService.onManifestAddonResolved(refreshSoon),
        dispatchSocketService.onConnected(refreshSoon),
      ];

      const shouldPoll = driverStatus === 'AVAILABLE' || Boolean(activeManifest);
      const intervalId = shouldPoll
        ? setInterval(() => {
            const due = dispatchSocketService.isConnected() ? POLL_WHEN_SOCKET_CONNECTED_MS : POLL_TICK_MS;
            if (Date.now() - lastRefreshAt >= due - 500) refresh();
          }, POLL_TICK_MS)
        : null;

      return () => {
        if (intervalId) clearInterval(intervalId);
        if (debounceId) clearTimeout(debounceId);
        unsubscribers.forEach((unsubscribe) => unsubscribe());
      };
    }, [activeManifest?.id, driver?.id, driverStatus, fetchDriverManifests, recoverPendingOffers]),
  );

  // An accident report puts the driver in INCIDENT on the server; the app has to
  // notice it (and later the operator re-opening the account) without a restart.
  // Nhận chuyến / kết thúc chuyến đổi BUSY <-> AVAILABLE phía fleet-service:
  // đọc lại ngay để nút trạng thái không kẹt ở giá trị cũ.
  useEffect(() => {
    void refreshDriverStatus();
  }, [activeManifest?.id, activeManifest?.status, refreshDriverStatus]);

  useFocusEffect(
    useCallback(() => {
      void refreshDriverStatus();
      if (driverStatus !== 'INCIDENT') return;
      const intervalId = setInterval(() => void refreshDriverStatus(), 15000);
      return () => clearInterval(intervalId);
    }, [driverStatus, refreshDriverStatus]),
  );

  useFocusEffect(
    useCallback(() => {
      void fetchUnreadCount();
    }, [fetchUnreadCount]),
  );

  const handleRefresh = () => {
    fetchDriverManifests(driver?.id);
  };

  const totalStops = activeManifest?.stops?.length || 0;
  const completedStops =
    activeManifest?.stops?.filter((s) => ['COMPLETED', 'SUCCESS'].includes(s.status as string)).length || 0;
  const openStops = [...(activeManifest?.stops ?? [])]
    .filter((s) => ['PENDING', 'IN_PROGRESS', 'ARRIVED'].includes(s.status))
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  const upcomingStops = openStops.filter((s) => s.id !== currentStop?.id);
  // Có chuyến đang chạy thì nút trạng thái hiện "ĐANG CHẠY CHUYẾN" ngay, không
  // chờ lần đọc lại trạng thái BUSY từ fleet-service (INCIDENT vẫn ưu tiên).
  const hasActiveTrip = activeManifest?.status === 'ASSIGNED' || activeManifest?.status === 'IN_PROGRESS';
  const displayedStatus = hasActiveTrip && driverStatus !== 'INCIDENT' ? 'BUSY' : driverStatus;
  const manifestStatusLabel =
    activeManifest?.status === 'IN_PROGRESS' ? 'ĐANG CHẠY' : activeManifest?.status === 'ASSIGNED' ? 'ĐÃ NHẬN' : activeManifest?.status;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
      >
        {/* Driver Header */}
        <Reveal style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerName}>
              <Text style={styles.greeting}>Xin chào,</Text>
              <Text style={styles.driverName} numberOfLines={1}>{driver?.fullName || 'Tài xế'}</Text>
            </View>
            <View style={styles.headerRight}>
              <NotificationBell onPress={() => navigation.navigate('Notifications')} />
              <PressableScale
                style={styles.incidentButton}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('ReportIncident')}
              >
                <Ionicons name="warning" size={14} color="#DC2626" />
                <Text style={styles.incidentButtonText}>Sự cố</Text>
              </PressableScale>
            </View>
          </View>

          <View style={styles.headerBottom}>
            <View style={styles.vehicleBadge}>
              <Ionicons name="car-sharp" size={14} color={DriverColors.primary} />
              <Text style={styles.vehicleText} numberOfLines={1}>
                Xe: <Text style={{fontWeight: 'bold'}}>{vehicle?.plateNumber || '—'}</Text> ({vehicle?.vehicleType || 'chưa rõ loại xe'})
              </Text>
            </View>
            <WalletWidget />
          </View>
        </Reveal>

        {/* Online / Offline Status Toggle */}
        <Reveal index={1}>
          <StatusToggle status={displayedStatus} onStatusChange={setDriverStatus} />
        </Reveal>

        {driverStatus === 'INCIDENT' && driver?.id && (
          <IncidentSupportCard
            driverId={driver.id}
            onOpenChat={(params) => navigation.navigate('Chat', params)}
          />
        )}

        {phoneVerified === false && (
          <PhoneVerificationBanner onPress={() => navigation.navigate('PhoneVerification')} />
        )}

        {(waitingSync > 0 || needsAttention > 0) && (
          <View style={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', borderWidth: 1, borderRadius: 12, padding: 12 }}>
            <Text style={{ color: '#0F172A', fontSize: 14, fontWeight: '700' }}>
              {needsAttention > 0 ? 'Có cập nhật cần kiểm tra' : 'Đang chờ đồng bộ'}
            </Text>
              <Text style={{ color: '#64748B', fontSize: 12, marginTop: 3 }}>
                {waitingSync} đang chờ · {needsAttention} cần xử lý. Chỉ xem là hoàn tất khi máy chủ xác nhận.
              </Text>
              {missingPhoto && <Text style={{ color: '#B45309', fontSize: 12, marginTop: 4 }}>
                Ảnh bằng chứng không còn trên máy. Mở lại điểm dừng để chọn hoặc chụp ảnh mới.
              </Text>}
          </View>
        )}

        {CONFIG.DISABLE_DEVICE_LOCATION && (
          <View style={styles.permissionWarning}>
            <Ionicons name="flask" size={16} color="#B45309" />
            <Text style={styles.permissionWarningText}>
              Vị trí giả lập: app không gửi GPS của máy, vị trí lấy từ driver-simulator. Chỉ dùng để test.
            </Text>
          </View>
        )}

        {/* Vị trí giả lập không cần quyền định vị nền của máy. */}
        {backgroundLocationDenied && !CONFIG.DISABLE_DEVICE_LOCATION && (driverStatus === 'AVAILABLE' || driverStatus === 'BUSY') && (
          <View style={styles.permissionWarning}>
            <Ionicons name="warning" size={16} color="#B45309" />
            <Text style={styles.permissionWarningText}>
              Chưa cấp quyền định vị nền — vị trí có thể ngừng cập nhật khi tắt màn hình hoặc chuyển app khác. Vào Cài đặt để cấp quyền "Luôn cho phép".
            </Text>
          </View>
        )}

        {/* Active Trip / Manifest Card */}
        {activeManifest ? (
          <Reveal index={2} style={styles.manifestCard}>
            <View style={styles.manifestHeader}>
              <View>
                <View style={styles.manifestCodeRow}>
                  <Text style={styles.manifestCode}>{activeManifest.manifestCode}</Text>
                  <View style={styles.manifestStatusBadge}>
                    <Text style={styles.manifestStatusText}>{manifestStatusLabel}</Text>
                  </View>
                </View>
                <Text style={styles.zoneText}>Khu vực: {activeManifest.zoneId || '—'}</Text>
              </View>

              <PressableScale
                onPress={() => navigation.navigate('ManifestDetail', { manifestId: activeManifest.id })}
                style={styles.viewRouteButton}
              >
                <Text style={styles.viewRouteText}>Xem tuyến</Text>
                <Ionicons name="chevron-forward" size={16} color="#2563EB" />
              </PressableScale>
            </View>

            {/* Trip Metrics */}
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Ionicons name="cube-outline" size={18} color="#64748B" />
                <Text style={styles.metricValue}>{activeManifest.totalOrders} đơn</Text>
                <Text style={styles.metricLabel}>Quy mô</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="navigate-outline" size={18} color="#64748B" />
                <Text style={styles.metricValue}>{activeManifest.totalDistanceKm?.toFixed(1) || 0} km</Text>
                <Text style={styles.metricLabel}>Quãng đường</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="time-outline" size={18} color="#64748B" />
                <Text style={styles.metricValue}>{Math.round(activeManifest.estimatedDurationMinutes || 0)} p</Text>
                <Text style={styles.metricLabel}>Ước tính</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="checkmark-done-outline" size={18} color="#64748B" />
                <Text style={styles.metricValue}>
                  {completedStops}/{totalStops}
                </Text>
                <Text style={styles.metricLabel}>Tiến độ</Text>
              </View>
            </View>

            {/* Current Step / Stop Target */}
            {currentStop ? (
              <View style={styles.currentStopContainer}>
                <Text style={styles.sectionTitle}>Chặng tiếp theo</Text>
                <StopCard
                  stop={currentStop}
                  isCurrent={true}
                  changeBadge={recentlyChangedStops[currentStop.id]}
                  onPress={() => navigation.navigate('StopDetail', { stop: currentStop })}
                />
                <PressableScale
                  activeOpacity={0.85}
                  onPress={() =>
                    currentStop.status === 'ARRIVED'
                      ? navigation.navigate('StopDetail', { stop: currentStop })
                      : navigation.navigate('Route')
                  }
                  style={styles.actionButton}
                >
                  <Ionicons name={currentStop.status === 'ARRIVED' ? 'checkmark-circle' : 'navigate'} size={18} color="#FFFFFF" />
                  <Text style={styles.actionButtonText}>
                    {currentStop.status === 'ARRIVED'
                      ? 'Tiếp tục xác nhận tại điểm dừng'
                      : currentStop.stopType === 'PICKUP'
                        ? 'Bắt đầu đi lấy hàng'
                        : currentStop.stopType === 'RETURN'
                          ? 'Bắt đầu đi hoàn hàng'
                          : 'Bắt đầu đi giao hàng'}
                  </Text>
                </PressableScale>

                {upcomingStops.length > 0 && (
                  <View style={styles.upcomingBox}>
                    <Text style={styles.sectionTitle}>Các điểm dừng sau ({upcomingStops.length})</Text>
                    {upcomingStops.slice(0, 3).map((stop) => (
                      <PressableScale
                        key={stop.id}
                        activeOpacity={0.8}
                        style={styles.upcomingRow}
                        onPress={() => navigation.navigate('StopDetail', { stop })}
                      >
                        <View style={[styles.upcomingBadge, stop.stopType === 'PICKUP' ? styles.upcomingPickup : styles.upcomingDelivery]}>
                          <Text style={styles.upcomingBadgeText}>{stop.sequenceOrder}</Text>
                        </View>
                        <Text style={styles.upcomingAddress} numberOfLines={1}>
                          {stop.stopType === 'PICKUP' ? 'Lấy' : stop.stopType === 'RETURN' ? 'Hoàn' : 'Giao'} · {stop.address || 'Địa chỉ điểm dừng'}
                        </Text>
                        {recentlyChangedStops[stop.id] && (
                          <Text style={styles.upcomingChange}>
                            {recentlyChangedStops[stop.id] === 'NEW' ? 'MỚI' : 'ĐỔI THỨ TỰ'}
                          </Text>
                        )}
                      </PressableScale>
                    ))}
                    {upcomingStops.length > 3 && (
                      <PressableScale onPress={() => navigation.navigate('ManifestDetail', { manifestId: activeManifest.id })}>
                        <Text style={styles.upcomingMore}>Xem tất cả {upcomingStops.length} điểm dừng</Text>
                      </PressableScale>
                    )}
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.allDoneBanner}>
                <Ionicons name="checkmark-circle" size={28} color="#10B981" />
                <Text style={styles.allDoneText}>Bạn đã hoàn tất tất cả điểm dừng trong chuyến này!</Text>
              </View>
            )}
          </Reveal>
        ) : (
          <Reveal index={2} style={styles.emptyCard}>
            <Ionicons name="cube-outline" size={40} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Chưa có chuyến hàng nào</Text>
            <Text style={styles.emptyDesc}>
              Giữ trạng thái trực tuyến. Khi có đơn phù hợp, app sẽ hiện hộp thoại nhận đơn kèm thông báo — bạn có vài chục giây để nhận. Chuyến đã nhận hiển thị ở đây.
            </Text>
            <PressableScale onPress={handleRefresh} style={styles.refreshButton}>
              <Ionicons name="refresh" size={16} color="#2563EB" />
              <Text style={styles.refreshButtonText}>Kiểm tra chuyến mới</Text>
            </PressableScale>
          </Reveal>
        )}

        {/* Quick Stats Footer */}
        <Reveal index={3} style={styles.quickStatsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>{completedStops}</Text>
            <Text style={styles.statBoxLabel}>Điểm dừng xong</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>{activeManifest?.totalWeight?.toFixed(1) || '0'} kg</Text>
            <Text style={styles.statBoxLabel}>Khối lượng chở</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>{openStops.length}</Text>
            <Text style={styles.statBoxLabel}>Điểm dừng còn lại</Text>
          </View>
        </Reveal>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    gap: 10,
    marginBottom: 8,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerName: {
    flex: 1,
  },
  headerBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greeting: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  driverName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  vehicleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    flexShrink: 1,
    gap: 4,
  },
  vehicleText: {
    fontSize: 11,
    color: '#1E40AF',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  incidentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  incidentButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
  },
  permissionWarning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  permissionWarningText: {
    flex: 1,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 16,
  },
  manifestCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  manifestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 12,
  },
  manifestCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  manifestCode: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  manifestStatusBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  manifestStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1E40AF',
  },
  zoneText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  viewRouteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
  },
  viewRouteText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  metricItem: {
    alignItems: 'center',
    flex: 1,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  metricLabel: {
    fontSize: 10,
    color: '#94A3B8',
  },
  currentStopContainer: {
    marginTop: 12,
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  actionButton: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    gap: 8,
    marginTop: 8,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  upcomingBox: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  upcomingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  upcomingBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upcomingPickup: { backgroundColor: '#10B981' },
  upcomingDelivery: { backgroundColor: '#F97316' },
  upcomingBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  upcomingAddress: { flex: 1, fontSize: 12, color: '#334155' },
  upcomingChange: { fontSize: 9, fontWeight: '800', color: '#B45309' },
  upcomingMore: { fontSize: 12, fontWeight: '700', color: '#2563EB', paddingVertical: 6 },
  allDoneBanner: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 6,
  },
  allDoneText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#065F46',
    textAlign: 'center',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderStyle: 'dashed',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#334155',
    marginTop: 12,
  },
  emptyDesc: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 16,
  },
  refreshButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  // Một dải số liệu, các ô chia bằng đường kẻ mảnh (không phải ba thẻ rời).
  quickStatsRow: {
    flexDirection: 'row',
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  statBox: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: '#E2E8F0',
  },
  statBoxValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statBoxLabel: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
});
