import { SafeAreaView } from 'react-native-safe-area-context';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useNotificationStore } from '../../store/useNotificationStore';
import { authApi } from '../../api/authApi';
import { fleetApi } from '../../api/fleetApi';

export const ProfileScreen = ({ navigation }: any) => {
  const { driver, vehicle, logout, setDriver, setVehicle, ensureValidAccessToken } = useAuthStore();
  const { unreadCount, fetchUnreadCount } = useNotificationStore();

  React.useEffect(() => {
    fetchUnreadCount();
  }, []);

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

  const handleLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn kết thúc ca làm việc và đăng xuất?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng Xuất',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={40} color="#2563EB" />
          </View>
          <Text style={styles.name}>{driver?.fullName || '—'}</Text>
          <Text style={styles.phone}>{driver?.phoneNumber || '—'}</Text>

          <View style={styles.badge}>
            <Text style={styles.badgeText}>BẰNG LÁI: {driver?.licenseNumber || '—'}</Text>
          </View>
        </View>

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

        {/* App Info */}
        <Text style={styles.sectionTitle}>HỆ THỐNG</Text>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('Notifications')}
          style={[styles.card, styles.menuRow]}
        >
          <Ionicons name="notifications-outline" size={20} color="#2563EB" />
          <Text style={styles.menuRowText}>Thông báo</Text>
          {unreadCount > 0 && (
            <View style={styles.menuBadge}>
              <Text style={styles.menuBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
            </View>
          )}
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phiên bản App</Text>
            <Text style={styles.infoValue}>1.0.0 (Vector Mobile)</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Máy chủ Dispatcher</Text>
            <Text style={styles.infoValue}>Online (AI VRP 2.0)</Text>
          </View>
        </View>

        {/* Logout Button */}
        <TouchableOpacity activeOpacity={0.85} onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={20} color="#DC2626" />
          <Text style={styles.logoutButtonText}>KẾT THÚC CA & ĐĂNG XUẤT</Text>
        </TouchableOpacity>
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
    gap: 10,
  },
  menuRowText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  menuBadge: {
    backgroundColor: '#DC2626',
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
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
