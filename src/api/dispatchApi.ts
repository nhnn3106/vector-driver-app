import axios from 'axios';
import { CONFIG } from '../constants/config';
import AsyncStorage from '@react-native-async-storage/async-storage';

const apiClient = axios.create({
  baseURL: `${CONFIG.API_BASE_URL}:8081/api/v1`, // Dispatch service runs on 8081
});

apiClient.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('driver_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const dispatchApi = {
  acceptManifest: async (manifestId: string) => {
    const response = await apiClient.post(`/dispatch/manifests/${manifestId}/accept`);
    return response.data;
  },
  rejectManifest: async (manifestId: string) => {
    const response = await apiClient.post(`/dispatch/manifests/${manifestId}/reject`);
    return response.data;
  },
};
