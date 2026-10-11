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

// Các endpoint /v1/auth/* không cần (và với /login, /refresh là chưa thể có)
// access token hợp lệ. Loại các đường này khỏi luồng ensure/refresh bên dưới,
// nếu không lời gọi refresh sẽ tự gắn interceptor lên chính nó và treo (đợi
// refresh xong mới gắn header, nhưng refresh lại phải đi qua interceptor này).
const AUTH_PATHS = [
  '/v1/auth/login',
  '/v1/auth/refresh',
  '/v1/auth/register-driver',
  '/v1/auth/register/phone-check',
  '/v1/auth/register/phone-verify',
  '/v1/auth/forgot-password',
  '/v1/auth/reset-password',
];
const isAuthPath = (url?: string) => !!url && AUTH_PATHS.some((path) => url.includes(path));

// require() trễ (trong thân hàm, không ở top-level) để tránh vòng phụ thuộc
// lúc load module: useAuthStore -> authApi -> client.
const getValidAccessToken = async (forceRefresh = false): Promise<string | null> => {
  const { useAuthStore } = require('../store/useAuthStore');
  return useAuthStore.getState().ensureValidAccessToken(forceRefresh);
};

apiClient.interceptors.request.use(async (config) => {
  try {
    if (config.headers && !config.headers.Authorization) {
      const token = isAuthPath(config.url)
        ? await AsyncStorage.getItem('driver_token')
        : await getValidAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch (error) {
    console.warn('[apiClient] Error reading token:', error);
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    if (response?.status === 401) {
      console.warn('[apiClient] Unauthorized 401 response');
      if (config && !config._retriedAfterRefresh && !isAuthPath(config.url)) {
        config._retriedAfterRefresh = true;
        try {
          const token = await getValidAccessToken(true);
          if (token) {
            config.headers = config.headers || {};
            config.headers.Authorization = `Bearer ${token}`;
            return apiClient(config);
          }
        } catch (refreshError) {
          console.warn('[apiClient] Failed to refresh session after 401:', refreshError);
        }
      }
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
    if (config.headers && !config.headers.Authorization) {
      const token = isAuthPath(config.url)
        ? await AsyncStorage.getItem('driver_token')
        : await getValidAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  } catch (error) {
    console.warn('[axios] Error reading token:', error);
  }
  return config;
});
