import { apiClient } from './client';
import type { Driver } from '../types';

export interface DriverLoginRequest {
  username: string;
  password: string;
}

export interface DriverLoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  isRoleSelected: boolean;
}

export interface DriverRegistrationRequest {
  fullName: string;
  phoneNumber: string;
  email?: string;
  password: string;
  nationalId: string;
  licenseNumber: string;
  licenseClass?: string;
}

interface CurrentUserResponse {
  id: string;
  roles: string[];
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
    const res = await apiClient.post('/api/v1/auth/login', request);
    return res.data?.data || res.data;
  },

  registerDriver: async (request: DriverRegistrationRequest): Promise<DriverLoginResponse> => {
    const res = await apiClient.post('/api/v1/auth/register-driver', request);
    return res.data?.data || res.data;
  },

  getCurrentUser: async (accessToken: string): Promise<CurrentUserResponse> => {
    const res = await apiClient.get('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.data?.data || res.data;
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
