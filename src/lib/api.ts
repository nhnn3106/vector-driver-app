import axios from 'axios';
import { storage } from './storage';
import { API_CONFIG } from '../constants/config';

export const api = axios.create({
  baseURL: API_CONFIG.GATEWAY_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach the JWT token
api.interceptors.request.use(
  async (config) => {
    const token = await storage.getItem('token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle token expiration
api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    // Basic handle for 401 unauthorized
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      // In a real scenario, you'd want to call the refresh token endpoint here
      // const refreshToken = await AsyncStorage.getItem('refreshToken');
      // const res = await axios.post(`${API_URL}/v1/auth/refresh`, { refreshToken });
      // await AsyncStorage.setItem('token', res.data.token);
      // originalRequest.headers.Authorization = `Bearer ${res.data.token}`;
      // return api(originalRequest);
      
      // For now, if 401, we just clear auth state (handled in store)
    }
    return Promise.reject(error);
  }
);
