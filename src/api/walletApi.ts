import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { CodSettlementQrDto, DriverAdvanceT0, PaymentTransaction, Wallet } from '../types';
import axios from 'axios';

export const walletApi = {
  // Lấy chi tiết ví của tài xế/người dùng
  getWalletByUserId: async (userId: string | number): Promise<Wallet> => {
    try {
      const res = await apiClient.get(`/api/v1/wallets/user/${userId}`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/user/${userId}`);
      return res.data?.data || res.data;
    }
  },

  // Tạo mã VietQR động để nộp lại tiền thu hộ COD
  getCodSettlementQr: async (driverId: string | number): Promise<CodSettlementQrDto> => {
    try {
      const res = await apiClient.get(`/api/v1/wallets/cod/qr/${driverId}`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/cod/qr/${driverId}`);
      return res.data?.data || res.data;
    }
  },

  // Yêu cầu ứng tiền cước nhanh T+0 cho chuyến đi vừa hoàn thành
  requestAdvanceT0: async (data: {
    driverId: number | string;
    manifestId: string;
    manifestCode?: string;
    tripEarnings?: number;
  }): Promise<DriverAdvanceT0> => {
    try {
      const res = await apiClient.post('/api/v1/wallets/advance-t0', data);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/advance-t0`, data);
      return res.data?.data || res.data;
    }
  },

  // Lấy lịch sử các khoản ứng cước T+0
  getAdvancesByDriverId: async (driverId: string | number): Promise<DriverAdvanceT0[]> => {
    try {
      const res = await apiClient.get(`/api/v1/wallets/advance-t0/history/${driverId}`);
      return res.data?.data || res.data || [];
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/advance-t0/history/${driverId}`);
      return res.data?.data || res.data || [];
    }
  },

  // Lấy lịch sử biến động số dư và giao dịch sổ cái ví
  getTransactionsByUserId: async (userId: string | number): Promise<PaymentTransaction[]> => {
    try {
      const res = await apiClient.get(`/api/v1/wallets/transactions/${userId}`);
      return res.data?.data || res.data || [];
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/transactions/${userId}`);
      return res.data?.data || res.data || [];
    }
  },

  // Ghi nhận thu tiền mặt COD (fallback khi không dùng message broker)
  recordCodCollection: async (data: {
    driverId: number | string;
    orderId: string;
    orderCode?: string;
    amount: number;
  }): Promise<Wallet> => {
    try {
      const res = await apiClient.post('/api/v1/wallets/cod/collect', data);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.PAYMENT_URL}/api/v1/wallets/cod/collect`, data);
      return res.data?.data || res.data;
    }
  },
};
