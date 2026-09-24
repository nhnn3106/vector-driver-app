import axios from 'axios';
import { apiClient } from './client';
import type { Driver, DriverVerifyStatus } from '../types';

export interface DriverLoginRequest {
  username: string;
  password: string;
}

export interface DriverLoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  refreshTokenExpiresAt: number;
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
  /** Lấy từ verifyRegistrationOtp — bắt buộc, chứng minh SĐT đã qua OTP. */
  phoneVerificationToken: string;
}

export interface PhoneVerificationTokenResponse {
  phoneVerificationToken: string;
  expiresInSeconds: number;
}

interface CurrentUserResponse {
  id: string;
  roles: string[];
  phoneNumber?: string | null;
  phoneVerified?: boolean;
  /** null nếu tài khoản chưa có hồ sơ tài xế (vd. vừa đăng ký, Fleet chưa kịp đồng bộ). */
  driverProfile?: { verifyStatus: DriverVerifyStatus } | null;
}

export interface ForgotPasswordRequest {
  username: string;
}

export interface ResetPasswordRequest {
  username: string;
  otp: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface CheckExistsRequest {
  phoneNumber?: string;
  email?: string;
  nationalId?: string;
}

export const authApi = {
  login: async (request: DriverLoginRequest): Promise<DriverLoginResponse> => {
    const res = await apiClient.post('/v1/auth/login', request);
    return res.data?.data || res.data;
  },

  refresh: async (refreshToken: string): Promise<DriverLoginResponse> => {
    const res = await apiClient.post('/v1/auth/refresh', { refreshToken });
    return res.data?.data || res.data;
  },

  registerDriver: async (request: DriverRegistrationRequest): Promise<DriverLoginResponse> => {
    const res = await apiClient.post('/v1/auth/register-driver', request);
    return res.data?.data || res.data;
  },

  // Đăng ký tài xế — bước 1: gửi OTP tới SĐT (chưa đăng nhập, API public).
  requestRegistrationOtp: async (phoneNumber: string): Promise<void> => {
    await apiClient.post('/v1/auth/register/phone-otp', { phoneNumber });
  },

  verifyRegistrationOtp: async (phoneNumber: string, otp: string): Promise<PhoneVerificationTokenResponse> => {
    const res = await apiClient.post('/v1/auth/register/phone-otp/verify', { phoneNumber, otp });
    return res.data?.data || res.data;
  },

  // Tài khoản đang đăng nhập (token do interceptor tự gắn) — dùng cho trạng
  // thái xác minh SĐT, vốn chỉ iam-service biết (hồ sơ fleet không có).
  getMyAccount: async (): Promise<CurrentUserResponse> => {
    const res = await apiClient.get('/v1/auth/me');
    return res.data?.data || res.data;
  },

  // Xác minh SĐT HIỆN TẠI của tài khoản đã đăng nhập (tài xế tạo trước khi
  // đăng ký bắt buộc OTP). Server tự lấy số từ tài khoản, không nhận số từ app.
  requestPhoneVerification: async (): Promise<string | undefined> => {
    const res = await apiClient.post('/v1/auth/phone/request-verify');
    return res.data?.message;
  },

  confirmPhoneVerification: async (otp: string): Promise<CurrentUserResponse> => {
    const res = await apiClient.post('/v1/auth/phone/confirm-verify', { otp });
    return res.data?.data || res.data;
  },

  getCurrentUser: async (accessToken: string): Promise<CurrentUserResponse> => {
    const res = await apiClient.get('/v1/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.data?.data || res.data;
  },

  forgotPassword: async (request: ForgotPasswordRequest): Promise<void> => {
    await apiClient.post('/v1/auth/forgot-password', request);
  },

  resetPassword: async (request: ResetPasswordRequest): Promise<void> => {
    await apiClient.post('/v1/auth/reset-password', request);
  },

  // iam-service thu hồi mọi session của tài khoản sau khi đổi thành công, nên
  // phía gọi phải tự đăng xuất ngay (xem SettingsScreen).
  changePassword: async (request: ChangePasswordRequest): Promise<void> => {
    await apiClient.post('/v1/auth/change-password', request);
  },

  getDriverProfile: async (userId: string, accessToken: string): Promise<Driver> => {
    const res = await apiClient.get(`/api/v1/drivers/user/${userId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.data?.data || res.data;
  },

  // iam-service trả 400 kèm message cụ thể ("Số điện thoại đã tồn tại"...) khi
  // trùng — không phải lỗi mạng, nên bắt ở đây và trả về dạng exists/message
  // thay vì bắt driver-app phải tự phân biệt "trùng dữ liệu" với "lỗi thật".
  checkExists: async (request: CheckExistsRequest): Promise<{ exists: boolean; message?: string }> => {
    try {
      await apiClient.post('/v1/auth/check-exists', request);
      return { exists: false };
    } catch (error: unknown) {
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        return { exists: true, message: error.response.data?.message };
      }
      throw error;
    }
  },
};
