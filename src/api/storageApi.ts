import { API_CONFIG } from '../constants/config';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const storageApi = {
  uploadImage: async (uri: string, filename?: string): Promise<string> => {
    try {
      const formData = new FormData();
      const fileType = uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
      const name = filename || `pod_${Date.now()}.jpg`;

      // @ts-ignore
      formData.append('file', {
        uri,
        name,
        type: fileType,
      });

      const token = await AsyncStorage.getItem('driver_token');
      const res = await fetch(`${API_CONFIG.STORAGE_URL}/v1/upload`, {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`Upload failed with status ${res.status}`);
      }

      const data = await res.json();
      return data.url || data.fileUrl || data.data?.url || uri;
    } catch (e: any) {
      console.warn('[storageApi] Upload fallback to local uri:', e.message);
      return uri;
    }
  },
};
