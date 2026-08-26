import { useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { useAuthStore } from '../store/useAuthStore';
import { locationSocketService } from '../services/LocationSocketService';
import { useTaskStore } from '../store/useTaskStore';
import {
  startLocationTracking as startBackgroundLocationTracking,
  stopLocationTracking as stopBackgroundLocationTracking,
} from '../services/locationService';

export function useLocationTracking() {
  const { driver, driverStatus, token } = useAuthStore();
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    // Chỉ bật socket và tracking khi tài xế đăng nhập và đang ONLINE / AVAILABLE
    const isTrackingActive = driver && (driverStatus === 'AVAILABLE' || driverStatus === 'BUSY');

    if (isTrackingActive) {
      locationSocketService.connect(token);
      startLocationTracking();
      void startBackgroundLocationTracking();
    } else {
      stopLocationTracking();
      locationSocketService.disconnect();
      void stopBackgroundLocationTracking();
    }

    return () => {
      stopLocationTracking();
      locationSocketService.disconnect();
      void stopBackgroundLocationTracking();
    };
  }, [driver?.id, driverStatus, token]);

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
          distanceInterval: 1, // Or when moved 1 meter
        },
        (location) => {
          // Lưu vào global store để RouteScreen lấy được
          useTaskStore.getState().setLocation({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            heading: location.coords.heading || 0,
          });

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
