import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { useAuthStore } from '../store/useAuthStore';
import { locationSocketService } from '../services/LocationSocketService';

export function useLocationTracking() {
  const { driver, driverStatus } = useAuthStore();
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    // Chỉ bật socket và tracking khi tài xế đăng nhập và đang ONLINE / AVAILABLE
    const isTrackingActive = driver && (driverStatus === 'AVAILABLE' || driverStatus === 'BUSY');

    if (isTrackingActive) {
      locationSocketService.connect();
      startLocationTracking();
    } else {
      stopLocationTracking();
      locationSocketService.disconnect();
    }

    return () => {
      stopLocationTracking();
      locationSocketService.disconnect();
    };
  }, [driver?.id, driverStatus]);

  const startLocationTracking = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.warn('Quyền truy cập vị trí bị từ chối.');
        return;
      }

      // Xoá subscription cũ nếu có
      if (locationSubscription.current) {
        locationSubscription.current.remove();
      }

      // Bắt đầu lắng nghe vị trí thay đổi
      locationSubscription.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 3000, // Emit every ~3 seconds minimum
          distanceInterval: 10, // Or when moved 10 meters
        },
        (location) => {
          if (driver?.id) {
            locationSocketService.emitLocation(
              driver.id,
              location.coords.latitude,
              location.coords.longitude
            );
          }
        }
      );
    } catch (error) {
      console.error('Lỗi khi theo dõi vị trí:', error);
    }
  };

  const stopLocationTracking = () => {
    if (locationSubscription.current) {
      locationSubscription.current.remove();
      locationSubscription.current = null;
    }
  };
}
