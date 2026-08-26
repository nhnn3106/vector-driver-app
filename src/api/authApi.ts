import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import axios from 'axios';

export interface DriverLoginRequest {
  phoneOrEmail: string;
  password?: string;
  otp?: string;
}

export interface DriverLoginResponse {
  accessToken: string;
  refreshToken?: string;
  user: {
    id: string;
    phone: string;
    email?: string;
    fullName?: string;
    role: string;
  };
}

export interface ForgotPasswordRequest {
  username: string;
}

export interface ResetPasswordRequest {
  username: string;
  otp: string;
  newPassword: string;
}

export const authApi = {
  login: async (request: DriverLoginRequest): Promise<DriverLoginResponse> => {
    try {
      const res = await apiClient.post('/api/v1/auth/login', request);
      return res.data?.data || res.data;
    } catch (e) {
      // Direct call fallback
      const res = await axios.post(`${API_CONFIG.IAM_URL}/api/v1/auth/login`, request);
      return res.data?.data || res.data;
    }
  },

  forgotPassword: async (request: ForgotPasswordRequest): Promise<void> => {
    try {
      await apiClient.post("/api/v1/auth/forgot-password", request);
    } catch {
      await axios.post(API_CONFIG.IAM_URL + "/api/v1/auth/forgot-password", request);
    }
  },

  resetPassword: async (request: ResetPasswordRequest): Promise<void> => {
    try {
      await apiClient.post("/api/v1/auth/reset-password", request);
    } catch {
      await axios.post(API_CONFIG.IAM_URL + "/api/v1/auth/reset-password", request);
    }
  },

  getDriverProfile: async (userId: string) => {
    try {
      const res = await apiClient.get(`/api/v1/drivers/user/${userId}`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.FLEET_URL}/api/v1/drivers/user/${userId}`);
      return res.data?.data || res.data;
    }
  },
};
