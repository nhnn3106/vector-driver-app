import { create } from 'zustand';
import { storage } from '../lib/storage';

export type NavigationApp = 'system' | 'google' | 'waze';

export interface AppSettings {
  /** Phát âm thanh khi có push notification lúc app đang mở (xem pushNotificationService). */
  notificationSound: boolean;
  /** Rung khi điểm đang đi tới bị đổi (xem RouteChangeBanner). */
  vibrateOnRouteChange: boolean;
  /** App bản đồ mở khi bấm "Chỉ đường" ở màn điểm dừng. */
  navigationApp: NavigationApp;
}

const SETTINGS_STORAGE_KEY = 'driver_app_settings';

const DEFAULT_SETTINGS: AppSettings = {
  notificationSound: true,
  vibrateOnRouteChange: true,
  navigationApp: 'system',
};

interface SettingsState extends AppSettings {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  resetSettings: () => Promise<void>;
}

const pickSettings = (state: AppSettings): AppSettings => ({
  notificationSound: state.notificationSound,
  vibrateOnRouteChange: state.vibrateOnRouteChange,
  navigationApp: state.navigationApp,
});

// Cài đặt thuộc về thiết bị chứ không thuộc tài khoản: không nằm trong
// AUTH_STORAGE_KEYS nên đăng xuất / bị thu hồi phiên vẫn giữ nguyên.
export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await storage.getItem(SETTINGS_STORAGE_KEY);
      const saved = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};
      set({ ...DEFAULT_SETTINGS, ...saved, hydrated: true });
    } catch (e) {
      console.warn('[Settings] Không đọc được cài đặt đã lưu, dùng mặc định:', e);
      set({ hydrated: true });
    }
  },

  updateSettings: async (patch) => {
    set(patch);
    await storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(pickSettings(get())));
  },

  resetSettings: async () => {
    set(DEFAULT_SETTINGS);
    await storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
  },
}));
