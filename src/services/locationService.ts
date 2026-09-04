import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';

const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Background location error:', error);
    return;
  }
  
  if (data) {
    const { locations } = data as { locations: Location.LocationObject[] };
    const location = locations[0];
    
    const { driverStatus, driver } = useAuthStore.getState();
    
    if ((driverStatus === 'AVAILABLE' || driverStatus === 'BUSY') && driver) {
      try {
        await apiClient.post('/api/v1/locations/update', {
          driverId: driver.id,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
        console.log('Location synced in background');
      } catch (err) {
        console.error('Failed to sync location:', err);
      }
    }
  }
});

export const startLocationTracking = async () => {
  const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
  if (foregroundStatus !== 'granted') {
    console.log('Foreground location permission denied');
    return;
  }

  const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
  if (backgroundStatus !== 'granted') {
    console.log('Background location permission denied');
    return;
  }

  const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  if (!hasStarted) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10000, // Update every 10 seconds
      distanceInterval: 10, // Or every 10 meters
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Vector Driver',
        notificationBody: 'Tracking location for deliveries',
      },
    });
    console.log('Location tracking started');
  }
};

export const stopLocationTracking = async () => {
  try {
    const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (hasStarted) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      console.log('Location tracking stopped');
    }
  } catch (error) {
    // TaskManager có thể đã tự huỷ đăng ký task (Fast Refresh, OS thu hồi
    // background task...) trước khi ta gọi stop — hasStarted vẫn báo true
    // do race condition. Không phải lỗi cần xử lý, chỉ log lại.
    console.warn('Không thể dừng background location task:', error);
  }
};
