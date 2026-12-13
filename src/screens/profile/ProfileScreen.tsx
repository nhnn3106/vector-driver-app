import { SafeAreaView } from 'react-native-safe-area-context';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { authApi } from '../../api/authApi';
import { fleetApi } from '../../api/fleetApi';
import { ScreenHeader } from '../../components/ScreenHeader';
import { MembershipTierCard, TierBadge } from '../../components/MembershipTierCard';
import { ratingApi } from '../../api/ratingApi';
import { DriverTierInfo } from '../../types';
import { usePhoneVerificationStatus } from '../../hooks/usePhoneVerificationStatus';

export const ProfileScreen = ({ navigation }: any) => {
  const { driver, vehicle, logout, setDriver, setVehicle, ensureValidAccessToken } = useAuthStore();

  // fleet-service attaches the vehicle in the background (RabbitMQ) right
  // after registration, so the store's snapshot can lag a few seconds behind
  // the DB. Refetch once on mount so this screen self-heals without needing
  // a fresh login.
  React.useEffect(() => {
    if (vehicle || !driver?.userId) return;
    (async () => {
      const token = await ensureValidAccessToken();
      if (!token) return;
      try {
        const refreshedDriver = await authApi.getDriverProfile(driver.userId, token);
        setDriver(refreshedDriver);
        if (refreshedDriver.currentVehicleId) {
          const refreshedVehicle = await fleetApi.getVehicleById(refreshedDriver.currentVehicleId, token);
          setVehicle(refreshedVehicle);
        }
      } catch (error) {
        console.warn('[ProfileScreen] Could not refresh vehicle assignment:', error);
      }
    })();
  }, [vehicle, driver?.userId]);

  const { phoneVerified } = usePhoneVerificationStatus();

  const [tier, setTier] = React.useState<DriverTierInfo | null>(null);
  const [tierLoading, setTierLoading] = React.useState(false);
  const [tierError, setTierError] = React.useState<string | null>(null);

  // Hạng chỉ đổi mỗi tuần nhưng phí nền tảng hiển thị phải đúng lúc tài xế
  // mở màn này, nên tải lại mỗi lần màn được focus.
  const loadTier = React.useCallback(async () => {
    setTierLoading(true);
    try {
      setTier(await ratingApi.getMyTier());
      setTierError(null);
    } catch (error: any) {
      setTierError(error?.response?.data?.message || 'Không tải được hạng thành viên.');
    } finally {
      setTierLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadTier();
    const unsubscribe = navigation?.addListener?.('focus', () => void loadTier());
    return unsubscribe;
  }, [navigation, loadTier]);

  const handleLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn kết thúc ca làm việc và đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Hồ sơ tài xế" />
      <ScrollView contentContainerStyle={styles.container}>
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={40} color="#2563EB" />
          </View>
          <Text style={styles.name}>{driver?.fullName || '—'}</Text>
          <Text style={styles.phone}>{driver?.phoneNumber || '—'}</Text>
          {phoneVerified === true && (
            <View style={styles.phoneStatusRow}>
              <Ionicons name="checkmark-circle" size={14} color="#059669" />
              <Text style={styles.phoneVerifiedText}>Đã xác minh</Text>
            </View>
          )}
          {phoneVerified === false && (
            <PressableScale style={styles.phoneStatusRow} onPress={() => navigation.navigate('PhoneVerification')}>
              <Ionicons name="alert-circle" size={14} color="#B45309" />
              <Text style={styles.phoneUnverifiedText}>Chưa xác minh · </Text>
              <Text style={styles.phoneVerifyLink}>Xác minh ngay</Text>
            </PressableScale>
          )}

          <View style={styles.badge}>
            <Text style={styles.badgeText}>BẰNG LÁI: {driver?.licenseNumber || '—'}</Text>
          </View>
          {tier && <TierBadge tier={tier} />}
        </View>

        {/* Membership tier */}
        <Text style={styles.sectionTitle}>HẠNG THÀNH VIÊN</Text>
        <MembershipTierCard tier={tier} loading={tierLoading} error={tierError} />

        {/* Assigned Vehicle Info */}
        <Text style={styles.sectionTitle}>PHƯƠNG TIỆN ĐƯỢC GÁN</Text>
        {vehicle ? (
          <View style={styles.card}>
            <View style={styles.vehicleRow}>
              <Ionicons name="car-sport-sharp" size={28} color="#2563EB" />
              <View style={{ flex: 1 }}>
                <Text style={styles.plateNumber}>{vehicle.plateNumber}</Text>
                <Text style={styles.vehicleType}>Loại xe: {vehicle.vehicleType}</Text>
              </View>
              <View style={styles.activeTag}>
                <Text style={styles.activeTagText}>HOẠT ĐỘNG</Text>
              </View>
            </View>

            <View style={styles.vehicleSpecs}>
              <View style={styles.specItem}>
                <Text style={styles.specLabel}>Tải trọng max</Text>
                <Text style={styles.specValue}>{vehicle.maxWeight} kg</Text>
              </View>
              <View style={styles.specItem}>
                <Text style={styles.specLabel}>Kích thước thùng</Text>
                <Text style={styles.specValue}>
                  {vehicle.boxLength}x{vehicle.boxWidth}x{vehicle.boxHeight} cm
                </Text>
              </View>
            </View>
          </View>
        ) : (
          // fleet-service links current_vehicle_id automatically the moment
          // the driver's self-declared vehicle document is processed (no
          // admin step) — this empty state just means the store hasn't
          // fetched that vehicle yet (e.g. it's still catching up right after
          // registration, or genuinely no vehicle was ever declared).
          <View style={styles.card}>
            <Text style={styles.emptyVehicleText}>
              Chưa có xe được gán. Nếu bạn vừa khai xe lúc đăng ký, hệ thống đang xử lý — hãy thử tải lại trang này sau ít phút.
            </Text>
          </View>
        )}

        {/* Settings */}
        <Text style={styles.sectionTitle}>ỨNG DỤNG</Text>
        <PressableScale activeOpacity={0.7} style={[styles.card, styles.menuRow]} onPress={() => navigation.navigate('Pricing')}>
          <View style={styles.menuIcon}>
            <Ionicons name="pricetags-outline" size={18} color="#2563EB" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuLabel}>Bảng giá cước</Text>
            <Text style={styles.menuHint}>Giá đang áp dụng, thay đổi sắp tới và thu nhập ước tính</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </PressableScale>
        <PressableScale activeOpacity={0.7} style={[styles.card, styles.menuRow]} onPress={() => navigation.navigate('Claims')}>
          <View style={styles.menuIcon}>
            <Ionicons name="document-text-outline" size={18} color="#2563EB" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuLabel}>Khiếu nại thiếu kiện</Text>
            <Text style={styles.menuHint}>Hồ sơ liên quan tới bạn, kết quả và giải trình</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </PressableScale>
        <PressableScale activeOpacity={0.7} style={[styles.card, styles.menuRow]} onPress={() => navigation.navigate('Settings')}>
          <View style={styles.menuIcon}>
            <Ionicons name="settings-outline" size={18} color="#2563EB" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.menuLabel}>Cài đặt</Text>
            <Text style={styles.menuHint}>Mật khẩu, thông báo, app chỉ đường, quyền truy cập</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </PressableScale>

        {/* Logout Button */}
        {__DEV__ && (
          <PressableScale
            onPress={() => navigation.navigate('OutboxSyncLab')}
            style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 14 }}
          >
            <Text style={{ color: '#0F172A', fontSize: 14, fontWeight: '700' }}>Developer · Outbox Sync Lab</Text>
            <Text style={{ color: '#64748B', fontSize: 12, marginTop: 3 }}>Xem queue thật, lỗi và thử đồng bộ lại</Text>
          </PressableScale>
        )}
        <PressableScale activeOpacity={0.85} onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          <Text style={styles.logoutButtonText}>Kết thúc ca và đăng xuất</Text>
        </PressableScale>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  phoneStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  phoneVerifiedText: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
  },
  phoneUnverifiedText: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '700',
  },
  phoneVerifyLink: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '800',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  container: {
    padding: 16,
    gap: 14,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 2,
    borderColor: '#BFDBFE',
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  phone: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  badge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 10,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  plateNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  vehicleType: {
    fontSize: 12,
    color: '#64748B',
  },
  activeTag: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  activeTagText: {
    color: '#065F46',
    fontSize: 10,
    fontWeight: '800',
  },
  emptyVehicleText: {
    fontSize: 12.5,
    color: '#64748B',
    lineHeight: 18,
  },
  vehicleSpecs: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 12,
    paddingTop: 10,
  },
  specItem: {
    flex: 1,
  },
  specLabel: {
    fontSize: 10,
    color: '#94A3B8',
  },
  specValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  menuHint: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    paddingVertical: 15,
    borderRadius: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  logoutButtonText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
