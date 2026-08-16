import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Bộ nhớ tạm (in-memory) phòng trường hợp chạy trên Expo Go thiếu Native Module
const memoryStorage = new Map<string, string>();

export const storage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        return window.localStorage.getItem(key);
      }
      return await AsyncStorage.getItem(key);
    } catch (e) {
      console.warn(`[Storage] get error cho ${key}, dùng bộ nhớ tạm.`);
      return memoryStorage.get(key) || null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.localStorage.setItem(key, value);
        return;
      }
      await AsyncStorage.setItem(key, value);
    } catch (e) {
      console.warn(`[Storage] set error cho ${key}, dùng bộ nhớ tạm.`);
      memoryStorage.set(key, value);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
        return;
      }
      await AsyncStorage.removeItem(key);
    } catch (e) {
      console.warn(`[Storage] remove error cho ${key}, dùng bộ nhớ tạm.`);
      memoryStorage.delete(key);
    }
  }
};
