import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from '../api/client';
import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';
import { useTaskStore } from '../store/useTaskStore';
import { locationSocketService } from './LocationSocketService';

const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';
const PENDING_LOCATION_KEY_PREFIX = 'vector:pending-location:';
let foregroundLocationRefreshInFlight: Promise<void> | null = null;

type LocationPayload = {
  driverId: string;
  latitude: number;
  longitude: number;
};

/**
 * Chỉ gọi request* khi chưa có quyền. Trên Android, request* luôn mở
 * GrantPermissionsActivity của hệ thống (kể cả khi đã cấp, nó tự đóng ngay)
 * -> app bị pause/resume, AppState nhảy background -> active, và thanh trạng
 * thái đổi màu icon theo cửa sổ đó. useLocationTracking lại gọi start lần nữa
 * mỗi khi AppState về active, nên xin quyền vô điều kiện thành vòng lặp làm
 * thanh trạng thái + icon định vị nhấp nháy liên tục.
 */
export async function ensureForegroundLocationPermission(): Promise<boolean> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!current.canAskAgain) return false;
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}

async function ensureBackgroundLocationPermission(): Promise<boolean> {
  const current = await Location.getBackgroundPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!current.canAskAgain) return false;
  const { status } = await Location.requestBackgroundPermissionsAsync();
  return status === 'granted';
}

const getPendingLocationKey = (driverId: string) =>
  `${PENDING_LOCATION_KEY_PREFIX}${driverId}`;

async function getPendingLocation(driverId: string): Promise<LocationPayload | null> {
  try {
    const raw = await AsyncStorage.getItem(getPendingLocationKey(driverId));
    if (!raw) return null;
    const payload = JSON.parse(raw) as LocationPayload;
    return payload.driverId === driverId ? payload : null;
  } catch (error) {
    console.warn('Unable to read pending location:', error);
    return null;
  }
}

async function savePendingLocation(payload: LocationPayload): Promise<void> {
  try {
    // Keep one newest fix per driver. Retrying every historical point after an
    // outage is expensive and would make the tracking marker jump backwards.
    await AsyncStorage.setItem(getPendingLocationKey(payload.driverId), JSON.stringify(payload));
  } catch (error) {
    console.warn('Unable to persist pending location:', error);
  }
}

async function postLocation(payload: LocationPayload): Promise<void> {
  await apiClient.post('/api/v1/locations/update', payload);
}

export async function syncPendingLocation(driverId: string): Promise<boolean> {
  const pending = await getPendingLocation(driverId);
  if (!pending) return false;

  try {
    await postLocation(pending);
    await AsyncStorage.removeItem(getPendingLocationKey(driverId));
    console.log('Pending location synced');
    return true;
  } catch {
    // Keep the last known position until the next foreground/background retry.
    return false;
  }
}

async function syncLocation(payload: LocationPayload): Promise<void> {
  try {
    // Flush a previous failed update first so the server-side last-known
    // position is monotonic when connectivity returns.
    await syncPendingLocation(payload.driverId);
    await postLocation(payload);
    await AsyncStorage.removeItem(getPendingLocationKey(payload.driverId));
  } catch (error) {
    await savePendingLocation(payload);
    throw error;
  }
}

/**
 * Gets one foreground GPS fix when a route screen regains focus. Continuous
 * tracking remains owned by useLocationTracking; this is only a one-shot
 * freshness check so returning from any tab never relies on an old store value.
 */
export function refreshForegroundLocation(): Promise<void> {
  if (foregroundLocationRefreshInFlight) {
    return foregroundLocationRefreshInFlight;
  }

  const refreshPromise = (async () => {
    const { driver, driverStatus } = useAuthStore.getState();
    if (!driver || (driverStatus !== 'AVAILABLE' && driverStatus !== 'BUSY')) {
      return;
    }

    // Test bằng driver-simulator: vị trí phải đến từ simulator, không phải
    // một phát GPS one-shot ở đây ghi đè lên nó khi màn hình route focus lại.
    if (CONFIG.DISABLE_DEVICE_LOCATION) {
      return;
    }

    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      console.warn('Unable to refresh route location: foreground permission is not granted.');
      return;
    }

    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const payload = {
        driverId: driver.id,
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };

      useTaskStore.getState().setLocation({
        latitude: payload.latitude,
        longitude: payload.longitude,
        heading: location.coords.heading || 0,
      });
      locationSocketService.emitLocation(
        payload.driverId,
        payload.latitude,
        payload.longitude,
      );

      try {
        await syncLocation(payload);
      } catch (error) {
        // syncLocation already persists the latest failed position for retry.
        console.warn('Unable to sync refreshed foreground location:', error);
      }
    } catch (error) {
      console.warn('Unable to read refreshed foreground location:', error);
    }
  })();

  foregroundLocationRefreshInFlight = refreshPromise;
  void refreshPromise.finally(() => {
    if (foregroundLocationRefreshInFlight === refreshPromise) {
      foregroundLocationRefreshInFlight = null;
    }
  });
  return refreshPromise;
}

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Background location error:', error);
    return;
  }
  
  // Task nền đã đăng ký từ bản cài trước (GPS thật) vẫn có thể còn chạy sau
  // khi chuyển sang vị trí giả lập: bỏ qua để không đè toạ độ của simulator.
  if (CONFIG.DISABLE_DEVICE_LOCATION) {
    return;
  }

  if (data) {
    const { locations } = data as { locations: Location.LocationObject[] };
    const location = locations[0];
    
    const { driverStatus, driver } = useAuthStore.getState();
    
    if ((driverStatus === 'AVAILABLE' || driverStatus === 'BUSY') && driver) {
      try {
        await syncLocation({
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
  if (!(await ensureForegroundLocationPermission())) {
    console.log('Foreground location permission denied');
    return;
  }

  const backgroundGranted = await ensureBackgroundLocationPermission();
  // Surface this in the UI (see HomeScreen) instead of only logging it -
  // silently losing tracking the moment the screen locks is easy to miss
  // until an order is already stuck.
  useAuthStore.getState().setBackgroundLocationDenied(!backgroundGranted);
  if (!backgroundGranted) {
    console.log('Background location permission denied');
    return;
  }

  const hasStarted = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  if (!hasStarted) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 10000, // Update every 10 seconds
      // 0 = không lọc theo quãng đường: đứng yên vẫn gửi mỗi ~10 s, nếu không
      // location-service quá 60 s không thấy GPS và fleet tự tắt nhận chuyến.
      distanceInterval: 0,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Vector Driver',
        notificationBody: 'Tracking location for deliveries',
      },
    });
    console.log('Location tracking started');
  }

  const driver = useAuthStore.getState().driver;
  if (driver) {
    void syncPendingLocation(driver.id);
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
