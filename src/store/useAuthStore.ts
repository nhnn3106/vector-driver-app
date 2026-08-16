import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Driver, DriverStatus, Vehicle } from '../types';
import { fleetApi } from '../api/fleetApi';

interface AuthState {
  token: string | null;
  driver: Driver | null;
  vehicle: Vehicle | null;
  driverStatus: DriverStatus;
  isLoading: boolean;

  setToken: (token: string) => Promise<void>;
  setDriver: (driver: Driver | null) => void;
  setVehicle: (vehicle: Vehicle | null) => void;
  setDriverStatus: (status: DriverStatus) => Promise<void>;
  login: (token: string, driver: Driver, vehicle?: Vehicle) => Promise<void>;
  logout: () => Promise<void>;
  initializeAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  driver: {
    id: 'd101',
    userId: 'u101',
    fullName: 'Nguyễn Văn Tài (Tài Xế #01)',
    phone: '0987654321',
    licenseNumber: 'B2-998877',
    currentVehicleId: 'v101',
    status: 'AVAILABLE',
  },
  vehicle: {
    id: 'v101',
    plateNumber: '51K-888.88',
    vehicleType: 'TRUCK',
    maxWeight: 1000,
    boxLength: 300,
    boxWidth: 160,
    boxHeight: 170,
    currentDriverId: 'd101',
    status: 'ACTIVE',
  },
  driverStatus: 'AVAILABLE',
  isLoading: false,

  setToken: async (token: string) => {
    await AsyncStorage.setItem('driver_token', token);
    set({ token });
  },

  setDriver: (driver) => set({ driver }),
  setVehicle: (vehicle) => set({ vehicle }),

  setDriverStatus: async (status: DriverStatus) => {
    const driver = get().driver;
    set({ driverStatus: status });
    if (driver?.id) {
      try {
        await fleetApi.updateDriverStatus(driver.id, status);
      } catch (e) {
        console.warn('Could not sync status with backend:', e);
      }
    }
  },

  login: async (token, driver, vehicle) => {
    await AsyncStorage.setItem('driver_token', token);
    await AsyncStorage.setItem('driver_profile', JSON.stringify(driver));
    if (vehicle) {
      await AsyncStorage.setItem('driver_vehicle', JSON.stringify(vehicle));
    }
    set({
      token,
      driver,
      vehicle: vehicle || null,
      driverStatus: driver.status || 'AVAILABLE',
    });
  },

  logout: async () => {
    await AsyncStorage.removeItem('driver_token');
    await AsyncStorage.removeItem('driver_profile');
    await AsyncStorage.removeItem('driver_vehicle');
    set({ token: null, driver: null, vehicle: null, driverStatus: 'OFFLINE' });
  },

  initializeAuth: async () => {
    set({ isLoading: true });
    try {
      const token = await AsyncStorage.getItem('driver_token');
      const profileStr = await AsyncStorage.getItem('driver_profile');
      const vehicleStr = await AsyncStorage.getItem('driver_vehicle');

      if (token && profileStr) {
        set({
          token,
          driver: JSON.parse(profileStr),
          vehicle: vehicleStr ? JSON.parse(vehicleStr) : null,
          driverStatus: 'AVAILABLE',
        });
      }
    } catch (e) {
      console.warn('Error loading auth from storage:', e);
    } finally {
      set({ isLoading: false });
    }
  },
}));
