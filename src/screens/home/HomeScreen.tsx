import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { StatusToggle } from '../../components/StatusToggle';
import { StopCard } from '../../components/StopCard';
import { WalletWidget } from '../../components/WalletWidget';
import { NotificationBell } from '../../components/NotificationBell';
import { DriverColors } from '../../constants/driver-theme';

export const HomeScreen = ({ navigation }: any) => {
  const { driver, vehicle, driverStatus, setDriverStatus, backgroundLocationDenied } = useAuthStore();
  const { activeManifest, currentStop, isLoading, fetchDriverManifests } = useTaskStore();
  const fetchUnreadCount = useNotificationStore((state) => state.fetchUnreadCount);

  // Bottom-tab screens remain mounted while the driver visits other pages.
  // Refresh on focus instead of relying on mount, and keep polling while this
  // tab is visible for both AVAILABLE (new offers) and BUSY (active route)
  // drivers.
  useFocusEffect(
    useCallback(() => {
      if (!driver?.id) return;

      void fetchDriverManifests(driver.id, true);
      const shouldPoll = driverStatus === 'AVAILABLE' || Boolean(activeManifest);
      if (!shouldPoll) return;

      const intervalId = setInterval(() => {
        void fetchDriverManifests(driver.id, true);
      }, 10000);

      return () => clearInterval(intervalId);
    }, [activeManifest?.id, driver?.id, driverStatus, fetchDriverManifests]),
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
    activeManifest?.stops?.filter((s) => s.status === 'COMPLETED').length || 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
      >
        {/* Driver Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerName}>
              <Text style={styles.greeting}>Xin chào,</Text>
              <Text style={styles.driverName} numberOfLines={1}>{driver?.fullName || 'Tài Xế'}</Text>
            </View>
            <View style={styles.headerRight}>
              <NotificationBell onPress={() => navigation.navigate('Notifications')} />
              <TouchableOpacity
                style={styles.incidentButton}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('ReportIncident')}
              >
                <Ionicons name="warning" size={14} color="#DC2626" />
                <Text style={styles.incidentButtonText}>Sự cố</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.headerBottom}>
            <View style={styles.vehicleBadge}>
              <Ionicons name="car-sharp" size={14} color={DriverColors.primary} />
              <Text style={styles.vehicleText} numberOfLines={1}>
                Xe: <Text style={{fontWeight: 'bold'}}>{vehicle?.plateNumber || '51K-123.45'}</Text> ({vehicle?.vehicleType || 'Xe tải'})
              </Text>
            </View>
            <WalletWidget />
          </View>
        </View>

        {/* Online / Offline Status Toggle */}
        <StatusToggle status={driverStatus} onStatusChange={setDriverStatus} />

        {backgroundLocationDenied && (driverStatus === 'AVAILABLE' || driverStatus === 'BUSY') && (
          <View style={styles.permissionWarning}>
            <Ionicons name="warning" size={16} color="#B45309" />
            <Text style={styles.permissionWarningText}>
              Chưa cấp quyền định vị nền — vị trí có thể ngừng cập nhật khi tắt màn hình hoặc chuyển app khác. Vào Cài đặt để cấp quyền "Luôn cho phép".
            </Text>
          </View>
        )}

        {/* Active Trip / Manifest Card */}
        {activeManifest ? (
          <View style={styles.manifestCard}>
            <View style={styles.manifestHeader}>
              <View>
                <View style={styles.manifestCodeRow}>
                  <Text style={styles.manifestCode}>{activeManifest.manifestCode}</Text>
                  <View style={styles.manifestStatusBadge}>
                    <Text style={styles.manifestStatusText}>{activeManifest.status}</Text>
                  </View>
                </View>
                <Text style={styles.zoneText}>Khu vực: {activeManifest.zoneId || 'HCM-ALL'}</Text>
              </View>

              <TouchableOpacity
                onPress={() => navigation.navigate('ManifestDetail', { manifestId: activeManifest.id })}
                style={styles.viewRouteButton}
              >
                <Text style={styles.viewRouteText}>Xem Tuyến</Text>
                <Ionicons name="chevron-forward" size={16} color="#2563EB" />
              </TouchableOpacity>
            </View>

            {/* Trip Metrics */}
            <View style={styles.metricsRow}>
              <View style={styles.metricItem}>
                <Ionicons name="cube-outline" size={18} color="#2563EB" />
                <Text style={styles.metricValue}>{activeManifest.totalOrders} đơn</Text>
                <Text style={styles.metricLabel}>Quy mô</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="navigate-outline" size={18} color="#059669" />
                <Text style={styles.metricValue}>{activeManifest.totalDistanceKm?.toFixed(1) || 0} km</Text>
                <Text style={styles.metricLabel}>Quãng đường</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="time-outline" size={18} color="#EA580C" />
                <Text style={styles.metricValue}>{Math.round(activeManifest.estimatedDurationMinutes || 0)} p</Text>
                <Text style={styles.metricLabel}>Ước tính</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="checkmark-done-outline" size={18} color="#7C3AED" />
                <Text style={styles.metricValue}>
                  {completedStops}/{totalStops}
                </Text>
                <Text style={styles.metricLabel}>Tiến độ</Text>
              </View>
            </View>

            {/* Current Step / Stop Target */}
            {currentStop ? (
              <View style={styles.currentStopContainer}>
                <Text style={styles.sectionTitle}>CHẶNG CẦN THỰC HIỆN TIẾP THEO:</Text>
                <StopCard
                  stop={currentStop}
                  isCurrent={true}
                  onPress={() => navigation.navigate('StopDetail', { stop: currentStop })}
                />
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('Route')}
                  style={styles.actionButton}
                >
                  <Ionicons name="navigate" size={18} color="#FFFFFF" />
                  <Text style={styles.actionButtonText}>
                    {currentStop.stopType === 'PICKUP'
                      ? 'BẮT ĐẦU ĐI LẤY HÀNG'
                      : currentStop.stopType === 'RETURN'
                        ? 'BẮT ĐẦU ĐI HOÀN HÀNG'
                        : 'BẮT ĐẦU ĐI GIAO HÀNG'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.allDoneBanner}>
                <Ionicons name="checkmark-circle" size={28} color="#10B981" />
                <Text style={styles.allDoneText}>Bạn đã hoàn tất tất cả điểm dừng trong chuyến này!</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Ionicons name="bicycle-outline" size={48} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Chưa Có Chuyến Hàng Nào</Text>
            <Text style={styles.emptyDesc}>
              Hãy giữ trạng thái TRỰC TUYẾN. Khi điều phối viên bấm gom chuyến từ hệ thống AI, lịch trình sẽ tự động hiển thị ở đây.
            </Text>
            <TouchableOpacity onPress={handleRefresh} style={styles.refreshButton}>
              <Ionicons name="refresh" size={16} color="#2563EB" />
              <Text style={styles.refreshButtonText}>Kiểm tra chuyến mới</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Quick Stats Footer */}
        <View style={styles.quickStatsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>{completedStops}</Text>
            <Text style={styles.statBoxLabel}>Điểm dừng xong</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>{activeManifest?.totalWeight?.toFixed(1) || '0'} kg</Text>
            <Text style={styles.statBoxLabel}>Khối lượng chở</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statBoxValue}>100%</Text>
            <Text style={styles.statBoxLabel}>Tỷ lệ đúng hẹn</Text>
          </View>
        </View>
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
  quickStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statBoxValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statBoxLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
});
