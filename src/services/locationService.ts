import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api } from '../lib/api';
import { useAuthStore } from '../store/useAuthStore';
import { useTaskStore } from '../store/useTaskStore';

const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Background location error:', error);
    return;
  }
  
  if (data) {
    const { locations } = data as { locations: Location.LocationObject[] };
    const location = locations[0];
    
    // Check if user is online
    const driverStatus = useTaskStore.getState().driverStatus;
    const user = useAuthStore.getState().user;
    
    if (driverStatus === 'ONLINE' && user) {
      try {
        await api.post('/api/v1/drivers/location', {
          driverId: user.id,
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          timestamp: location.timestamp,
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
  const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  if (hasStarted) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    console.log('Location tracking stopped');
  }
};
