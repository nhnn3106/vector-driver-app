import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG } from '../constants/config';

export const apiClient = axios.create({
  baseURL: API_CONFIG.GATEWAY_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('driver_token');
    if (token && config.headers && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (error) {
    console.warn('[apiClient] Error reading token:', error);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      console.warn('[apiClient] Unauthorized 401 response');
    }
    return Promise.reject(error);
  }
);

/**
 * Nhiều module gọi thẳng từng service bằng `axios.get/post` chứ không qua
 * `apiClient` (đường dự phòng khi gateway không sẵn sàng). Từ khi fleet, order,
 * payment và storage bật xác thực, những lời gọi đó sẽ nhận 401 nếu thiếu token.
 *
 * Gắn interceptor lên instance axios mặc định để mọi đường đều mang token.
 * `apiClient` tạo bằng `axios.create` nên không thừa hưởng cái này — không có
 * chuyện gắn token hai lần.
 */
axios.interceptors.request.use(async (config) => {
  try {
    const token = await AsyncStorage.getItem('driver_token');
    if (token && config.headers && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (error) {
    console.warn('[axios] Error reading token:', error);
  }
  return config;
});
