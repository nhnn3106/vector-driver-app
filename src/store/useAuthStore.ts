import { create } from 'zustand';
import axios from 'axios';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Driver, DriverStatus, DriverVerifyStatus, Vehicle } from '../types';
import { fleetApi } from '../api/fleetApi';
import { authApi } from '../api/authApi';
import { unregisterPushNotificationsAsync } from '../services/pushNotificationService';

const SESSION_REVOKED_MESSAGE =
  'Tài khoản vừa được đăng nhập ở một thiết bị khác nên phiên này đã kết thúc.';

const AUTH_STORAGE_KEYS = [
  'driver_token',
  'driver_refresh_token',
  'driver_token_expires_at',
  'driver_refresh_token_expires_at',
  'driver_profile',
  'driver_vehicle',
  'driver_verify_status',
] as const;
const ACCESS_TOKEN_REFRESH_BUFFER_MS = 60_000;
const REFRESH_TOKEN_REFRESH_BUFFER_MS = 60_000;

let refreshInFlight: Promise<string | null> | null = null;

const persistSession = async (
  accessToken: string,
  refreshToken: string,
  expiresIn: number,
  refreshTokenExpiresAt: number,
) => {
  const tokenExpiresAt = Date.now() + Math.max(0, expiresIn) * 1000;
  await AsyncStorage.multiSet([
    ['driver_token', accessToken],
    ['driver_refresh_token', refreshToken],
    ['driver_token_expires_at', String(tokenExpiresAt)],
    ['driver_refresh_token_expires_at', String(refreshTokenExpiresAt)],
  ]);
  return { tokenExpiresAt, refreshTokenExpiresAt };
};

const clearPersistedSession = () => AsyncStorage.multiRemove([...AUTH_STORAGE_KEYS]);

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  tokenExpiresAt: number | null;
  refreshTokenExpiresAt: number | null;
  driver: Driver | null;
  vehicle: Vehicle | null;
  driverStatus: DriverStatus;
  /** null = chưa biết (chưa tải xong); PENDING/REJECTED chặn vào HomeTabs, xem AppNavigator. */
  verifyStatus: DriverVerifyStatus | null;
  /** Lý do admin từ chối KYC (chỉ có khi verifyStatus = REJECTED). */
  rejectReason: string | null;
  isLoading: boolean;
  /** True khi initializeAuth đã đọc xong phiên lưu trong AsyncStorage (có hay
   *  không có token). Trước đó token luôn null nên App giữ splash, tránh chớp
   *  màn Đăng nhập rồi mới nhảy vào Trang chủ. */
  isHydrated: boolean;
  /** True once expo-location reports background permission is not granted -
   *  location then only updates while the app is in the foreground. Read by
   *  HomeScreen to warn the driver instead of silently losing tracking. */
  backgroundLocationDenied: boolean;
  /** Set khi phiên bị đăng xuất do bị thu hồi (đăng nhập ở thiết bị khác) chứ
   *  không phải do người dùng tự bấm đăng xuất. AppNavigator hiển thị rồi tự
   *  xoá cờ này sau khi đã báo cho tài xế biết vì sao họ bị đưa về màn đăng nhập. */
  forcedLogoutMessage: string | null;

  setToken: (token: string) => Promise<void>;
  setDriver: (driver: Driver | null) => void;
  setVehicle: (vehicle: Vehicle | null) => void;
  setDriverStatus: (status: DriverStatus) => Promise<void>;
  /** Re-reads the driver's status from fleet-service and adopts server-driven changes (INCIDENT, BUSY from a trip). */
  refreshDriverStatus: () => Promise<void>;
  /** Server tự chuyển AVAILABLE -> OFFLINE (vd. quá 60 s không nhận GPS): đổi nút trạng thái và báo tài xế. */
  markOfflineByServer: (reason?: string) => Promise<void>;
  setBackgroundLocationDenied: (denied: boolean) => void;
  clearForcedLogoutMessage: () => void;
  /** Gọi khi phát hiện session đã bị thu hồi (refresh trả 401, hoặc socket bị server chủ động ngắt). */
  forceLogoutSessionRevoked: () => Promise<void>;
  login: (
    token: string,
    refreshToken: string,
    expiresIn: number,
    refreshTokenExpiresAt: number,
    driver: Driver,
    verifyStatus: DriverVerifyStatus | null,
    vehicle?: Vehicle | null,
  ) => Promise<void>;
  ensureValidAccessToken: (forceRefresh?: boolean) => Promise<string | null>;
  logout: () => Promise<void>;
  initializeAuth: () => Promise<void>;
  /** Gọi lại /v1/auth/me để kiểm tra admin đã duyệt KYC chưa (màn hình chờ xác minh dùng để "Thử lại"). */
  refreshVerifyStatus: () => Promise<DriverVerifyStatus | null>;
}

// Đang lưu lệnh bật/tắt của chính tài xế: không để trạng thái server (chưa kịp đổi) đè lên.
let statusSavesInFlight = 0;

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  refreshToken: null,
  tokenExpiresAt: null,
  refreshTokenExpiresAt: null,
  driver: null,
  vehicle: null,
  driverStatus: 'OFFLINE',
  verifyStatus: null,
  rejectReason: null,
  isLoading: false,
  isHydrated: false,
  backgroundLocationDenied: false,
  forcedLogoutMessage: null,

  setBackgroundLocationDenied: (denied: boolean) => set({ backgroundLocationDenied: denied }),
  clearForcedLogoutMessage: () => set({ forcedLogoutMessage: null }),

  forceLogoutSessionRevoked: async () => {
    if (!get().token && !get().driver) return;
    await clearPersistedSession();
    set({
      token: null,
      refreshToken: null,
      tokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      driver: null,
      vehicle: null,
      driverStatus: 'OFFLINE',
      verifyStatus: null,
      forcedLogoutMessage: SESSION_REVOKED_MESSAGE,
    });
  },

  setToken: async (token: string) => {
    await AsyncStorage.setItem('driver_token', token);
    set({ token, tokenExpiresAt: null });
  },

  setDriver: (driver) => set({ driver }),
  setVehicle: (vehicle) => set({ vehicle }),

  setDriverStatus: async (status: DriverStatus) => {
    const driver = get().driver;
    const previousStatus = get().driverStatus;

    if (driver?.currentVehicleId && status !== 'BUSY') {
      // Allow changing status
    }

    set({ driverStatus: status });
    if (driver?.id) {
      statusSavesInFlight += 1;
      try {
        await fleetApi.updateDriverStatus(driver.id, status);
        // Keep the cached driver snapshot in sync so a cold start doesn't
        // read back the status from before this change (see initializeAuth,
        // which otherwise has no other way to know this happened).
        const updatedDriver = { ...driver, status };
        set({ driver: updatedDriver });
        await AsyncStorage.setItem('driver_profile', JSON.stringify(updatedDriver));
      } catch (e: any) {
        // Roll back the optimistic flip above — e.g. fleet-service rejects
        // any change while an accident incident is open (DriverStatus.INCIDENT),
        // and leaving the local toggle on the requested-but-rejected value
        // would show the driver a status the backend never actually applied.
        set({ driverStatus: previousStatus });
        console.warn('Could not sync status with backend:', e);
        const message = e?.response?.data?.message || 'Không thể đổi trạng thái, vui lòng thử lại.';
        Alert.alert('Không thể đổi trạng thái', message);
      } finally {
        statusSavesInFlight -= 1;
      }
    }
  },

  markOfflineByServer: async (reason?: string) => {
    // Chỉ AVAILABLE mới bị server tự tắt (mất GPS quá lâu); BUSY/INCIDENT có luồng riêng.
    if (get().driverStatus !== 'AVAILABLE' || statusSavesInFlight > 0) return;
    const driver = get().driver;
    const updatedDriver = driver ? { ...driver, status: 'OFFLINE' as DriverStatus } : driver;
    set({ driverStatus: 'OFFLINE', driver: updatedDriver });
    if (updatedDriver) {
      await AsyncStorage.setItem('driver_profile', JSON.stringify(updatedDriver));
    }
    Alert.alert(
      'Đã tắt nhận chuyến',
      reason === 'LOCATION_TIMEOUT'
        ? 'Hệ thống không nhận được vị trí của bạn hơn 1 phút nên đã tạm tắt nhận chuyến. Kiểm tra GPS / mạng rồi bật lại nhận chuyến.'
        : 'Hệ thống đã tắt nhận chuyến của bạn. Bật lại để tiếp tục nhận chuyến.',
    );
  },

  refreshDriverStatus: async () => {
    const driver = get().driver;
    if (!driver?.id) return;
    try {
      const fresh = await fleetApi.getDriverById(driver.id);
      // Only server-driven transitions are adopted here: INCIDENT (opened by the
      // backend after an accident, closed by the operator) and BUSY (set when a
      // trip is accepted, cleared back to AVAILABLE when it ends). The
      // driver's own AVAILABLE/OFFLINE toggle stays local so a refresh never
      // fights an optimistic flip that is still being saved.
      const current = get().driverStatus;
      const serverDriven = (status?: string) => status === 'INCIDENT' || status === 'BUSY';
      const statusChanged =
        fresh?.status &&
        fresh.status !== current &&
        (serverDriven(fresh.status) || serverDriven(current));
      if (statusChanged) {
        set({ driver: fresh, driverStatus: fresh.status });
        await AsyncStorage.setItem('driver_profile', JSON.stringify(fresh));
      } else if (fresh?.status === 'OFFLINE' && current === 'AVAILABLE') {
        // Server tự tắt nhận chuyến lúc app không nghe được socket (chạy nền, rớt mạng).
        await get().markOfflineByServer('LOCATION_TIMEOUT');
      }
    } catch (e) {
      console.warn('Could not refresh driver status:', e);
    }
  },

  login: async (token, refreshToken, expiresIn, refreshTokenExpiresAt, driver, verifyStatus, vehicle) => {
    const { tokenExpiresAt: newTokenExpiresAt, refreshTokenExpiresAt: newRefreshTokenExpiresAt } =
      await persistSession(token, refreshToken, expiresIn, refreshTokenExpiresAt);
    await AsyncStorage.setItem('driver_profile', JSON.stringify(driver));
    await AsyncStorage.setItem('driver_verify_status', verifyStatus || '');
    if (vehicle) {
      await AsyncStorage.setItem('driver_vehicle', JSON.stringify(vehicle));
    }
    set({
      token,
      refreshToken,
      tokenExpiresAt: newTokenExpiresAt,
      refreshTokenExpiresAt: newRefreshTokenExpiresAt,
      driver,
      vehicle: vehicle || null,
      driverStatus: driver.status || 'AVAILABLE',
      verifyStatus,
    });
  },

  ensureValidAccessToken: async (forceRefresh = false) => {
    const { token, refreshToken, tokenExpiresAt } = get();
    const tokenHasEnoughLifetime =
      token && tokenExpiresAt && tokenExpiresAt - Date.now() > ACCESS_TOKEN_REFRESH_BUFFER_MS;

    if (!forceRefresh && tokenHasEnoughLifetime) {
      return token;
    }

    if (!refreshToken) {
      console.warn('Phiên đăng nhập không còn refresh token. Vui lòng đăng nhập lại.');
      await clearPersistedSession();
      set({
        token: null,
        refreshToken: null,
        tokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        driver: null,
        vehicle: null,
        driverStatus: 'OFFLINE',
        verifyStatus: null,
      });
      return null;
    }

    if (refreshInFlight) {
      return refreshInFlight;
    }

    refreshInFlight = (async () => {
      try {
        const refreshedSession = await authApi.refresh(refreshToken);
        if (!refreshedSession.accessToken || !refreshedSession.refreshToken) {
          throw new Error('IAM did not return a complete refreshed session.');
        }

        const { tokenExpiresAt: refreshedTokenExpiresAt, refreshTokenExpiresAt: refreshedRefreshTokenExpiresAt } =
          await persistSession(
            refreshedSession.accessToken,
            refreshedSession.refreshToken,
            refreshedSession.expiresIn,
            refreshedSession.refreshTokenExpiresAt,
          );
        set({
          token: refreshedSession.accessToken,
          refreshToken: refreshedSession.refreshToken,
          tokenExpiresAt: refreshedTokenExpiresAt,
          refreshTokenExpiresAt: refreshedRefreshTokenExpiresAt,
        });
        return refreshedSession.accessToken;
      } catch (error) {
        console.warn('Không thể làm mới phiên đăng nhập tài xế:', error);
        // Chỉ đăng xuất khi IAM thực sự từ chối refresh token (401/403: hết hạn,
        // hoặc bị thu hồi vì đăng nhập ở thiết bị khác - xem revokeAllSessions
        // bên iam-service). Lỗi mạng/timeout/5xx chỉ là tạm thời: giữ nguyên phiên
        // để tài xế đang chạy qua vùng sóng yếu không bị văng ra màn đăng nhập
        // (và outbox POD không bị dừng), lần gọi sau sẽ thử refresh lại.
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (status !== 401 && status !== 403) {
          return null;
        }
        const sessionRevoked = status === 401;
        await clearPersistedSession();
        set({
          token: null,
          refreshToken: null,
          tokenExpiresAt: null,
          refreshTokenExpiresAt: null,
          driver: null,
          vehicle: null,
          driverStatus: 'OFFLINE',
          verifyStatus: null,
          forcedLogoutMessage: sessionRevoked ? SESSION_REVOKED_MESSAGE : get().forcedLogoutMessage,
        });
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  },

  logout: async () => {
    // Gọi trong khi token còn hợp lệ, trước khi xoá session khỏi storage.
    await unregisterPushNotificationsAsync();
    await clearPersistedSession();
    set({
      token: null,
      refreshToken: null,
      tokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      driver: null,
      vehicle: null,
      driverStatus: 'OFFLINE',
      verifyStatus: null,
    });
  },

  refreshVerifyStatus: async () => {
    const token = get().token;
    if (!token) return null;
    try {
      const currentUser = await authApi.getCurrentUser(token);
      const verifyStatus = currentUser.driverProfile?.verifyStatus ?? null;
      set({ verifyStatus, rejectReason: currentUser.driverProfile?.rejectReason ?? null });
      await AsyncStorage.setItem('driver_verify_status', verifyStatus || '');
      return verifyStatus;
    } catch (e) {
      console.warn('Could not refresh driver verify status, keeping cached value:', e);
      return get().verifyStatus;
    }
  },

  initializeAuth: async () => {
    set({ isLoading: true });
    try {
      const storedValues = await AsyncStorage.multiGet([...AUTH_STORAGE_KEYS]);
      const stored = Object.fromEntries(storedValues);
      const token = stored.driver_token;
      const refreshToken = stored.driver_refresh_token;
      const tokenExpiresAt = Number(stored.driver_token_expires_at);
      const refreshTokenExpiresAt = Number(stored.driver_refresh_token_expires_at);
      const profileStr = stored.driver_profile;
      const vehicleStr = stored.driver_vehicle;
      const verifyStatusStr = stored.driver_verify_status;

      if (token && refreshToken && Number.isFinite(tokenExpiresAt) && profileStr) {
        const driver = JSON.parse(profileStr) as Driver;
        const vehicle = vehicleStr ? JSON.parse(vehicleStr) as Vehicle : null;
        const verifyStatus = (verifyStatusStr || null) as DriverVerifyStatus | null;

        const accessTokenNearExpiry = tokenExpiresAt - Date.now() <= ACCESS_TOKEN_REFRESH_BUFFER_MS;
        const refreshTokenNearExpiry =
          Number.isFinite(refreshTokenExpiresAt) &&
          refreshTokenExpiresAt - Date.now() <= REFRESH_TOKEN_REFRESH_BUFFER_MS;

        if (accessTokenNearExpiry || refreshTokenNearExpiry) {
          // Do not expose a soon-to-expire session to sockets while a fresh pair is issued.
          set({ refreshToken, tokenExpiresAt, refreshTokenExpiresAt, verifyStatus });
          const refreshedToken = await get().ensureValidAccessToken(true);
          if (!refreshedToken) {
            // IAM từ chối refresh token -> ensureValidAccessToken đã xoá phiên.
            if (!get().refreshToken) return;
            // Chỉ là mất mạng lúc mở app: vẫn vào app bằng phiên đã lưu (xem
            // lịch trình, outbox giữ POD chờ gửi); request sau sẽ refresh lại.
            set({ token });
          }
        } else {
          set({ token, refreshToken, tokenExpiresAt, refreshTokenExpiresAt, verifyStatus });
        }

        // Show the cached snapshot immediately so the UI isn't blank while
        // we check, but the cache is only ever a starting guess: it's not
        // updated on every status change made from another session/device,
        // and previously wasn't even updated locally (see setDriverStatus).
        // The driver record in fleet-service is the only source of truth.
        set({
          driver,
          vehicle,
          driverStatus: driver.status || 'AVAILABLE',
          // Đã đủ token + hồ sơ cache để vào app; phần dưới chỉ làm mới từ server.
          isHydrated: true,
        });

        try {
          const freshDriver = await fleetApi.getDriverById(driver.id);
          if (freshDriver?.status) {
            set({ driver: freshDriver, driverStatus: freshDriver.status });
            await AsyncStorage.setItem('driver_profile', JSON.stringify(freshDriver));
          }
        } catch (e) {
          if (axios.isAxiosError(e) && e.response?.status === 404) {
            // The cached driver.id no longer exists in fleet-service (e.g. the
            // record was deleted/recreated) — every driverId-scoped call would
            // keep 404ing forever otherwise, with no way for the driver to
            // recover short of manually clearing app data. Force a clean re-login.
            console.warn('Cached driver no longer exists in fleet-service; forcing logout.', e);
            await clearPersistedSession();
            set({
              token: null,
              refreshToken: null,
              tokenExpiresAt: null,
              refreshTokenExpiresAt: null,
              driver: null,
              vehicle: null,
              driverStatus: 'OFFLINE',
              verifyStatus: null,
              forcedLogoutMessage: 'Tài khoản tài xế không còn tồn tại. Vui lòng đăng nhập lại.',
            });
            return;
          }
          // No network at cold start: keep showing the cached guess above
          // rather than blocking login on it.
          console.warn('Could not refresh driver status from server, using cached value:', e);
        }

        // Also re-check verify status: this is what unblocks the pending-verification
        // screen the moment an admin approves the driver without them re-logging in.
        await get().refreshVerifyStatus();
      } else if (token || profileStr) {
        // Sessions written by older app versions have no refresh token. Clear them
        // instead of repeatedly opening an unauthorized location socket.
        await clearPersistedSession();
      }
    } catch (e) {
      console.warn('Error loading auth from storage:', e);
    } finally {
      set({ isLoading: false, isHydrated: true });
    }
  },
}));
