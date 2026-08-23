import React, { useEffect, useState, useRef } from 'react';
import { Alert, StyleSheet, View, Text, Platform, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useTaskStore } from '../../store/useTaskStore';
import { routingApi } from '../../api/routingApi';
import { DriverColors } from '../../constants/driver-theme';
import { useLocationTracking } from '../../hooks/useLocationTracking';

export default function RouteScreen({ navigation }: any) {
  const mapRef = useRef<MapView>(null);
  const { currentStop, location, updateStopStatus } = useTaskStore();
  
  // Track location
  useLocationTracking();

  const [routeCoords, setRouteCoords] = useState<{ latitude: number; longitude: number }[]>([]);
  const [distance, setDistance] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isRouting, setIsRouting] = useState(false);
  const [isConfirmingArrival, setIsConfirmingArrival] = useState(false);

  const lastFetchedCoords = useRef<{ lat: number; lng: number } | null>(null);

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
    if (!currentStop || !location || !currentStop.lat || !currentStop.lng) return;
    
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
      try {
        setIsRouting(true);
        const result = await routingApi.getRoute(
          { lat: location.latitude, lng: location.longitude },
          { lat: currentStop.lat!, lng: currentStop.lng! }
        );
        
        if (result.coordinates.length > 0) {
          setRouteCoords(result.coordinates);
          setDistance(result.distance);
          setDuration(result.duration);
          
          lastFetchedCoords.current = {
            lat: location.latitude,
            lng: location.longitude
          };
        }
      } catch (e: any) {
        console.warn('Cannot fetch route:', e.message);
      } finally {
        setIsRouting(false);
      }
    };
    
    fetchRoute();
  }, [currentStop?.id, location?.latitude, location?.longitude]);

  const lastCameraUpdate = useRef<{ lat: number; lng: number; heading: number; time: number } | null>(null);

  // Update map camera to follow driver (3rd person view)
  useEffect(() => {
    if (!location || !mapRef.current) return;
    
    const now = Date.now();
    const last = lastCameraUpdate.current;
    
    // Throttle camera updates to avoid jitter (e.g., at most once per 2 seconds, or if significant turn)
    let shouldUpdate = false;
    if (!last) {
      shouldUpdate = true;
    } else {
      const timeDiff = now - last.time;
      const headingDiff = Math.abs((location.heading || 0) - last.heading);
      const dist = getDistanceFromLatLonInMeters(
        location.latitude,
        location.longitude,
        last.lat,
        last.lng
      );
      
      // Update if > 2 seconds have passed, OR turned more than 15 degrees, OR moved more than 20 meters
      if (timeDiff > 2000 || headingDiff > 15 || dist > 20) {
        shouldUpdate = true;
      }
    }

    if (shouldUpdate) {
      // Smoothly animate the camera to follow the user in a 3D perspective
      mapRef.current.animateCamera({
        center: { latitude: location.latitude, longitude: location.longitude },
        pitch: 65, // 3D perspective
        heading: location.heading || 0,
        zoom: 18,
      }, { duration: 1500 });
      
      lastCameraUpdate.current = {
        lat: location.latitude,
        lng: location.longitude,
        heading: location.heading || 0,
        time: now,
      };
    }
  }, [location?.latitude, location?.longitude, location?.heading]);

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

  const distanceToStop = React.useMemo(() => {
    if (!location || !currentStop.lat || !currentStop.lng) return null;
    return getDistanceFromLatLonInMeters(location.latitude, location.longitude, currentStop.lat, currentStop.lng);
  }, [location, currentStop.lat, currentStop.lng]);

  const hasArrived = currentStop.status === 'ARRIVED';

  const handleConfirmArrival = async () => {
    setIsConfirmingArrival(true);
    try {
      await updateStopStatus(currentStop.id, 'ARRIVED', { notes: 'Driver confirmed arrival at the stop.' });
      navigation.navigate('ProofOfDelivery', { stop: { ...currentStop, status: 'ARRIVED' } });
    } catch (error: any) {
      Alert.alert('Không thể xác nhận', error.message || 'Vui lòng thử lại khi kết nối ổn định.');
    } finally {
      setIsConfirmingArrival(false);
    }
  };

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude: location?.latitude || 10.8231,
          longitude: location?.longitude || 106.6297,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        }}
        showsUserLocation={false}
        showsCompass={false}
        showsScale={false}
      >
        {/* Driver Location Marker */}
        {location && (
          <Marker
            coordinate={{ latitude: location.latitude, longitude: location.longitude }}
            anchor={{ x: 0.5, y: 0.5 }}
            rotation={location.heading || 0}
            flat
          >
            <View style={styles.driverMarker}>
              <Ionicons name="navigate-circle" size={42} color={DriverColors.primary} />
            </View>
          </Marker>
        )}

        {/* Destination Marker */}
        {currentStop.lat && currentStop.lng && (
          <Marker
            coordinate={{ latitude: currentStop.lat, longitude: currentStop.lng }}
          >
            <View style={[styles.destMarker, isPickup ? styles.pickupMarker : styles.deliveryMarker]}>
              <Ionicons name={isPickup ? "cube" : "home"} size={16} color="#FFF" />
            </View>
          </Marker>
        )}

        {/* Route Polyline */}
        {displayRouteCoords.length > 0 && (
          <Polyline
            coordinates={displayRouteCoords}
            strokeColor={isPickup ? "#10B981" : "#2563EB"}
            strokeWidth={6}
          />
        )}
      </MapView>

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
              <Text style={styles.badgeText}>{isPickup ? 'ĐANG ĐẾN ĐIỂM LẤY HÀNG' : 'ĐANG ĐẾN ĐIỂM GIAO'}</Text>
            </View>
            <Text style={styles.sequenceText}>Trạm #{currentStop.sequenceOrder}</Text>
          </View>
          
          <Text style={styles.addressText} numberOfLines={2}>
            {currentStop.address}
          </Text>
          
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
        </View>
      </SafeAreaView>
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
  map: {
    ...StyleSheet.absoluteFillObject,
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
  driverMarker: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 30,
    padding: 2,
  },
  destMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
  pickupMarker: {
    backgroundColor: '#10B981',
  },
  deliveryMarker: {
    backgroundColor: '#F97316',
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
});
