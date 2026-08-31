import { create } from 'zustand';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Driver, DriverStatus, Vehicle } from '../types';
import { fleetApi } from '../api/fleetApi';
import { authApi } from '../api/authApi';
import { unregisterPushNotificationsAsync } from '../services/pushNotificationService';

const AUTH_STORAGE_KEYS = [
  'driver_token',
  'driver_refresh_token',
  'driver_token_expires_at',
  'driver_refresh_token_expires_at',
  'driver_profile',
  'driver_vehicle',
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
  isLoading: boolean;

  setToken: (token: string) => Promise<void>;
  setDriver: (driver: Driver | null) => void;
  setVehicle: (vehicle: Vehicle | null) => void;
  setDriverStatus: (status: DriverStatus) => Promise<void>;
  login: (
    token: string,
    refreshToken: string,
    expiresIn: number,
    refreshTokenExpiresAt: number,
    driver: Driver,
    vehicle?: Vehicle | null,
  ) => Promise<void>;
  ensureValidAccessToken: (forceRefresh?: boolean) => Promise<string | null>;
  logout: () => Promise<void>;
  initializeAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  refreshToken: null,
  tokenExpiresAt: null,
  refreshTokenExpiresAt: null,
  driver: null,
  vehicle: null,
  driverStatus: 'OFFLINE',
  isLoading: false,

  setToken: async (token: string) => {
    await AsyncStorage.setItem('driver_token', token);
    set({ token, tokenExpiresAt: null });
  },

  setDriver: (driver) => set({ driver }),
  setVehicle: (vehicle) => set({ vehicle }),

  setDriverStatus: async (status: DriverStatus) => {
    const driver = get().driver;
    
    if (driver?.currentVehicleId && status !== 'BUSY') {
      // Allow changing status
    }

    set({ driverStatus: status });
    if (driver?.id) {
      try {
        await fleetApi.updateDriverStatus(driver.id, status);
      } catch (e) {
        console.warn('Could not sync status with backend:', e);
      }
    }
  },

  login: async (token, refreshToken, expiresIn, refreshTokenExpiresAt, driver, vehicle) => {
    const { tokenExpiresAt: newTokenExpiresAt, refreshTokenExpiresAt: newRefreshTokenExpiresAt } =
      await persistSession(token, refreshToken, expiresIn, refreshTokenExpiresAt);
    await AsyncStorage.setItem('driver_profile', JSON.stringify(driver));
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
        await clearPersistedSession();
        set({
          token: null,
          refreshToken: null,
          tokenExpiresAt: null,
          refreshTokenExpiresAt: null,
          driver: null,
          vehicle: null,
          driverStatus: 'OFFLINE',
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
    });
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

      if (token && refreshToken && Number.isFinite(tokenExpiresAt) && profileStr) {
        const driver = JSON.parse(profileStr) as Driver;
        const vehicle = vehicleStr ? JSON.parse(vehicleStr) as Vehicle : null;

        const accessTokenNearExpiry = tokenExpiresAt - Date.now() <= ACCESS_TOKEN_REFRESH_BUFFER_MS;
        const refreshTokenNearExpiry =
          Number.isFinite(refreshTokenExpiresAt) &&
          refreshTokenExpiresAt - Date.now() <= REFRESH_TOKEN_REFRESH_BUFFER_MS;

        if (accessTokenNearExpiry || refreshTokenNearExpiry) {
          // Do not expose a soon-to-expire session to sockets while a fresh pair is issued.
          set({ refreshToken, tokenExpiresAt, refreshTokenExpiresAt });
          const refreshedToken = await get().ensureValidAccessToken(true);
          if (!refreshedToken) return;
        } else {
          set({ token, refreshToken, tokenExpiresAt, refreshTokenExpiresAt });
        }

        set({
          driver,
          vehicle,
          driverStatus: driver.status || 'AVAILABLE',
        });
      } else if (token || profileStr) {
        // Sessions written by older app versions have no refresh token. Clear them
        // instead of repeatedly opening an unauthorized location socket.
        await clearPersistedSession();
      }
    } catch (e) {
      console.warn('Error loading auth from storage:', e);
    } finally {
      set({ isLoading: false });
    }
  },
}));
