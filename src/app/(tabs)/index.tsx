import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { useTaskStore } from '../../store/useTaskStore';
import { authApi } from '../../api/authApi';
import { fleetApi } from '../../api/fleetApi';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';

export default function DashboardScreen() {
  const { driver, driverStatus, setDriverStatus, setDriver, setVehicle } = useAuthStore();
  const { 
    activeManifest, 
    offeredManifests,
    fetchDriverManifests, 
    acceptManifest,
    rejectManifest,
    isLoading 
  } = useTaskStore();
  
  const router = useRouter();

  useEffect(() => {
    fetchDriverManifests(driver?.id);

    // Polling background refresh to automatically show new tasks
    const intervalId = setInterval(() => {
      const isOnline = driverStatus === 'AVAILABLE' || driverStatus === 'BUSY';
      if (driver?.id && isOnline) {
        fetchDriverManifests(driver?.id, true);
      }
    }, 10000);

    return () => clearInterval(intervalId);
  }, [driver?.id, driverStatus]);

  useEffect(() => {
    const fetchDriverData = async () => {
      // @ts-ignore
      const userId = driver?.userId || driver?.id;
      if (userId) {
        try {
          const profile = await authApi.getDriverProfile(userId);
          if (profile) {
            setDriver(profile);
            if (profile.currentVehicleId) {
              const vehicleData = await fleetApi.getVehicleById(profile.currentVehicleId);
              setVehicle(vehicleData);
            }
          }
        } catch (error) {
          console.warn("Failed to fetch driver data", error);
        }
      }
    };
    fetchDriverData();
  }, [driver?.id]);

  const isOnline = driverStatus === 'AVAILABLE' || driverStatus === 'BUSY';

  const handleToggleStatus = () => {
    if (driver) {
      if (activeManifest && activeManifest.status !== 'COMPLETED' && activeManifest.status !== 'CANCELLED') {
        Alert.alert('Lỗi', 'Không thể đổi trạng thái khi đang thực hiện đơn hàng.');
        return;
      }
      const newStatus = isOnline ? 'OFFLINE' : 'AVAILABLE';
      setDriverStatus(newStatus);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.mapBackground}>
        <View style={styles.mapGrid}>
           {/* Mock Map Image or Pattern Grid */}
           <View style={styles.gridCells}>
              {Array.from({ length: 40 }).map((_, i) => (
                <View key={i} style={styles.gridCell} />
              ))}
           </View>
        </View>
        
        {/* Dark overlay when offline */}
        {!isOnline && (
          <View style={styles.offlineOverlay} />
        )}
      </View>

      <SafeAreaView edges={['top']} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.driverInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {driver?.fullName?.charAt(0) || 'D'}
              </Text>
            </View>
            <View>
              <Text style={styles.greeting}>Good morning,</Text>
              <Text style={styles.driverName}>{driver?.fullName || 'Driver'}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.notificationButton}>
            <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <SafeAreaView edges={['bottom']} style={styles.bottomArea}>
        
        {/* Active Task Card */}
        {activeManifest && isOnline && (
          <View style={styles.taskCard}>
            <View style={styles.taskHeader}>
              <View>
                <Text style={styles.assignmentLabel}>Current Assignment</Text>
                <Text style={styles.orderTitle}>{activeManifest.manifestCode}</Text>
              </View>
              <View style={styles.statusPill}>
                <Text style={styles.statusText}>{activeManifest.status}</Text>
              </View>
            </View>

            <View style={styles.routeSection}>
              <View style={styles.routeMarkers}>
                <View style={[styles.routeDot, styles.pickupDot]} />
                <View style={styles.routeLine} />
                <View style={[styles.routeDot, styles.dropoffDot]} />
              </View>
              <View style={styles.routeAddresses}>
                <Text style={styles.pickupAddress} numberOfLines={1}>Warehouse (Pickup)</Text>
                <Text style={styles.dropoffAddress} numberOfLines={1}>Customer Address (Dropoff)</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={styles.detailsButton}
              onPress={() => router.push(`/(tabs)/tasks/${activeManifest.id}` as any)}
            >
              <Text style={styles.detailsButtonText}>Xem chi tiết</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}

        {/* Offered Task Cards */}
        {offeredManifests && offeredManifests.length > 0 && isOnline && (
          <View>
            {offeredManifests.map((manifest) => (
              <View key={manifest.id} style={styles.taskCard}>
                <View style={styles.taskHeader}>
                  <View>
                    <Text style={styles.assignmentLabel}>New Assignment Offer</Text>
                    <Text style={styles.orderTitle}>{manifest.manifestCode}</Text>
                  </View>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{manifest.status}</Text>
                  </View>
                </View>

                <View style={styles.routeSection}>
                  <View style={styles.routeMarkers}>
                    <View style={[styles.routeDot, styles.pickupDot]} />
                    <View style={styles.routeLine} />
                    <View style={[styles.routeDot, styles.dropoffDot]} />
                  </View>
                  <View style={styles.routeAddresses}>
                    <Text style={styles.pickupAddress} numberOfLines={1}>Warehouse (Pickup)</Text>
                    <Text style={styles.dropoffAddress} numberOfLines={1}>Customer Address (Dropoff)</Text>
                  </View>
                </View>

                <View style={styles.actionRow}>
                  <TouchableOpacity 
                    style={[styles.actionButton, styles.rejectButton]}
                    onPress={() => rejectManifest(manifest.id)}
                    disabled={isLoading}
                  >
                    <Text style={styles.rejectButtonText}>Từ chối</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={[styles.actionButton, styles.acceptButton]}
                    onPress={() => acceptManifest(manifest.id)}
                    disabled={isLoading}
                  >
                    {isLoading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.acceptButtonText}>Nhận đơn</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Big Status Toggle Button */}
        <TouchableOpacity
          style={[styles.statusButton, isOnline ? styles.onlineButton : styles.offlineButton]}
          onPress={handleToggleStatus}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name={isOnline ? 'power' : 'power-outline'} size={24} color="#FFFFFF" />
              <Text style={styles.statusButtonText}>
                {isOnline ? 'GO OFFLINE' : 'GO ONLINE'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: DriverColors.surface },
  mapBackground: { ...StyleSheet.absoluteFillObject, backgroundColor: DriverColors.border },
  mapGrid: { ...StyleSheet.absoluteFillObject, opacity: 0.2 },
  gridCells: { flexDirection: 'row', flexWrap: 'wrap' },
  gridCell: { width: '25%', height: 128, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  offlineOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  header: { position: 'absolute', top: 0, right: 0, left: 0, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 24, backgroundColor: 'rgba(15,23,42,0.72)' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  driverInfo: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 48, height: 48, marginRight: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: DriverColors.border, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.background },
  avatarText: { color: DriverColors.primary, fontSize: 20, fontWeight: '700' },
  greeting: { color: 'rgba(255,255,255,0.9)', fontSize: 14 },
  driverName: { color: DriverColors.background, fontSize: 20, fontWeight: '700' },
  notificationButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: DriverRadii.pill, backgroundColor: 'rgba(255,255,255,0.2)' },
  bottomArea: { position: 'absolute', right: 0, bottom: 0, left: 0, paddingHorizontal: 16, paddingBottom: 24 },
  taskCard: { marginBottom: 16, padding: 20, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.large, backgroundColor: DriverColors.background, ...DriverShadow },
  taskHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 },
  assignmentLabel: { marginBottom: 4, color: DriverColors.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  orderTitle: { color: DriverColors.heading, fontSize: 20, fontWeight: '700' },
  statusPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: DriverRadii.pill, backgroundColor: 'rgba(0,86,210,0.1)' },
  statusText: { color: DriverColors.primary, fontSize: 12, fontWeight: '700' },
  routeSection: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  routeMarkers: { alignItems: 'center', marginRight: 12 },
  routeDot: { width: 12, height: 12, borderRadius: DriverRadii.pill },
  pickupDot: { backgroundColor: DriverColors.primary },
  dropoffDot: { backgroundColor: DriverColors.success },
  routeLine: { width: 2, height: 24, marginVertical: 4, backgroundColor: DriverColors.border },
  routeAddresses: { flex: 1 },
  pickupAddress: { marginBottom: 12, color: DriverColors.heading, fontSize: 14, fontWeight: '500' },
  dropoffAddress: { marginTop: 4, color: DriverColors.heading, fontSize: 14, fontWeight: '500' },
  detailsButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, borderRadius: DriverRadii.small, backgroundColor: DriverColors.heading },
  detailsButtonText: { marginRight: 8, color: DriverColors.background, fontSize: 16, fontWeight: '700' },
  statusButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 20, borderRadius: DriverRadii.pill, ...DriverShadow },
  onlineButton: { backgroundColor: DriverColors.success },
  offlineButton: { backgroundColor: DriverColors.heading },
  statusButtonText: { marginLeft: 12, color: DriverColors.background, fontSize: 20, fontWeight: '700', letterSpacing: 0.6 },
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 8 },
  actionButton: { flex: 1, paddingVertical: 16, borderRadius: DriverRadii.small, alignItems: 'center', justifyContent: 'center' },
  acceptButton: { backgroundColor: DriverColors.primary },
  rejectButton: { backgroundColor: 'transparent', borderWidth: 1, borderColor: DriverColors.danger },
  acceptButtonText: { color: DriverColors.background, fontSize: 16, fontWeight: '700' },
  rejectButtonText: { color: DriverColors.danger, fontSize: 16, fontWeight: '700' },
});

