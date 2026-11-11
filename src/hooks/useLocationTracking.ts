import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Location from 'expo-location';
import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';
import { locationSocketService } from '../services/LocationSocketService';
import { useTaskStore } from '../store/useTaskStore';
import {
  ensureForegroundLocationPermission,
  startLocationTracking as startBackgroundLocationTracking,
  stopLocationTracking as stopBackgroundLocationTracking,
} from '../services/locationService';

// location-service coi tài xế mất kết nối sau 60 s không có vị trí (DRIVER_SOFT_TIMEOUT_MS).
const LOCATION_HEARTBEAT_MS = 20_000;
const HEARTBEAT_TICK_MS = 5_000;

export function useLocationTracking() {
  const { driver, driverStatus, token, ensureValidAccessToken } = useAuthStore();
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastEmitAt = useRef(0);

  useEffect(() => {
    // Chỉ bật socket và tracking khi tài xế đăng nhập và đang ONLINE / AVAILABLE
    const isTrackingActive = driver && (driverStatus === 'AVAILABLE' || driverStatus === 'BUSY');

    let isDisposed = false;

    const connectIfNeeded = async () => {
      if (isDisposed) return;
      if (!locationSocketService.isConnected()) {
        const validToken = await ensureValidAccessToken();
        if (isDisposed || !validToken) return;
        locationSocketService.connect(validToken, () => ensureValidAccessToken(true));
      }

      // Test "nhận cuốc xe" bằng driver-simulator (kéo-thả vị trí) thay vì đi
      // thật ngoài đường: giữ nguyên socket để vẫn nhận offer/broadcast, chỉ
      // đổi nguồn cấp vị trí — nghe lại broadcast của chính mình từ
      // location-service thay vì đọc GPS thật của máy.
      if (CONFIG.DISABLE_DEVICE_LOCATION) {
        console.log('[useLocationTracking] Chế độ vị trí giả lập (driver-simulator) đang bật.');
        // Task GPS nền còn sót từ bản cài trước thì dừng hẳn.
        void stopBackgroundLocationTracking();
        if (driver?.id) {
          locationSocketService.watchOwnLocation(driver.id, (loc) => {
            useTaskStore.getState().setLocation({ latitude: loc.latitude, longitude: loc.longitude, heading: 0 });
          });
        }
        return;
      }

      locationSocketService.unwatchOwnLocation();
      void startLocationTracking();
      void startBackgroundLocationTracking();
    };

    if (isTrackingActive) {
      void connectIfNeeded();
    }
    // Nhánh không active không cần tự gọi stop ở đây — cleanup bên dưới đã
    // luôn chạy khi dependency đổi (kể cả active -> inactive) hoặc unmount.
    // Gọi thêm ở đây từng gây race: cleanup của effect cũ và nhánh else của
    // effect mới cùng gọi stopBackgroundLocationTracking() gần như đồng thời,
    // cả hai đều thấy hasStarted=true trước khi lệnh đầu dừng xong task, nên
    // lệnh thứ hai gọi stop trên task đã bị huỷ -> TaskNotFoundException.

    // socket.io tự ngừng reconnect sau reconnectionAttempts (5 lần) - một
    // đợt mất mạng dài hơn khoảng đó thì không tự nối lại được nữa dù wifi
    // đã có lại, vì không có gì kích hoạt lại connect(). Bù bằng cách thử
    // nối lại mỗi khi app quay về foreground.
    const appStateSubscription = isTrackingActive
      ? AppState.addEventListener('change', (nextState: AppStateStatus) => {
          if (nextState === 'active') {
            void connectIfNeeded();
          }
        })
      : null;

    return () => {
      isDisposed = true;
      appStateSubscription?.remove();
      stopLocationTracking();
      locationSocketService.disconnect();
      void stopBackgroundLocationTracking();
    };
  }, [driver?.id, driverStatus, token]);

  const startLocationTracking = async () => {
    try {
      // Đang theo dõi rồi (AppState về active gọi lại) thì giữ nguyên, không
      // gỡ rồi tạo lại watcher — mỗi lần tạo lại làm icon định vị chớp tắt.
      // Effect đổi driver/token/status đã tự gỡ watcher ở cleanup.
      if (locationSubscription.current) return;

      if (!(await ensureForegroundLocationPermission())) {
        console.warn('Quyền truy cập vị trí bị từ chối.');
        return;
      }

      // Bắt đầu lắng nghe vị trí thay đổi. distanceInterval = 0: Android coi đây là
      // quãng dịch chuyển tối thiểu — đặt > 0 thì máy đứng yên sẽ không có vị trí
      // mới nào, location-service quá 60 s không thấy GPS và fleet tự tắt nhận chuyến.
      locationSubscription.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 3000, // Emit every ~3 seconds minimum
          distanceInterval: 0,
        },
        (location) => {
          lastEmitAt.current = Date.now();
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

      // Lưới an toàn: một số máy vẫn ngừng trả vị trí khi đứng yên (tiết kiệm pin)
      // dù distanceInterval = 0. Gửi lại vị trí gần nhất để server biết tài xế còn online.
      if (!heartbeatTimer.current) {
        heartbeatTimer.current = setInterval(() => {
          if (Date.now() - lastEmitAt.current < LOCATION_HEARTBEAT_MS) return;
          const last = useTaskStore.getState().location;
          const driverId = useAuthStore.getState().driver?.id;
          if (!last || !driverId) return;
          lastEmitAt.current = Date.now();
          locationSocketService.emitLocation(driverId, last.latitude, last.longitude);
        }, HEARTBEAT_TICK_MS);
      }
    } catch (error) {
      console.error('Lỗi khi theo dõi vị trí:', error);
    }
  };

  const stopLocationTracking = () => {
    if (heartbeatTimer.current) {
      clearInterval(heartbeatTimer.current);
      heartbeatTimer.current = null;
    }
    if (locationSubscription.current) {
      locationSubscription.current.remove();
      locationSubscription.current = null;
    }
  };
}
