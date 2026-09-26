import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { BankAccount, DeliveryCollectionQrDto, DeliveryCollectionStatusDto, DriverAdvanceT0, PaymentTransaction, Wallet, WalletDepositQrDto, WithdrawalRequest } from '../types';
import axios from 'axios';

export const walletApi = {
  // Lấy chi tiết ví của tài xế/người dùng
  getWalletByUserId: async (userId: string | number): Promise<Wallet> => {
    const res = await apiClient.get(`/api/v1/wallets/user/${userId}`);
    return res.data?.data || res.data;
  },

  // Tạo mã VietQR động để nạp tiền vào số dư khả dụng ("VEC NAP ...")
  getDepositQr: async (userId: string | number, suggestedAmount?: number): Promise<WalletDepositQrDto> => {
    const res = await apiClient.get(`/api/v1/wallets/deposit/qr/${userId}`, {
      params: suggestedAmount ? { amount: suggestedAmount } : undefined,
    });
    return res.data?.data || res.data;
  },

  // Tạo mã VietQR động để nạp tiền ký quỹ (điều kiện để được nhận đơn)
  getCollateralDepositQr: async (userId: string | number, suggestedAmount?: number): Promise<WalletDepositQrDto> => {
    const res = await apiClient.get(`/api/v1/wallets/collateral/qr/${userId}`, {
      params: suggestedAmount ? { amount: suggestedAmount } : undefined,
    });
    return res.data?.data || res.data;
  },

  // Yêu cầu ứng tiền cước nhanh T+0 cho chuyến đi vừa hoàn thành
  requestAdvanceT0: async (data: {
    driverId: number | string;
    manifestId: string;
    manifestCode?: string;
    tripEarnings?: number;
  }): Promise<DriverAdvanceT0> => {
    const res = await apiClient.post('/api/v1/wallets/advance-t0', data);
    return res.data?.data || res.data;
  },

  // Lấy lịch sử các khoản ứng cước T+0
  getAdvancesByDriverId: async (driverId: string | number): Promise<DriverAdvanceT0[]> => {
    const res = await apiClient.get(`/api/v1/wallets/advance-t0/history/${driverId}`);
    return res.data?.data || res.data || [];
  },

  // Lấy lịch sử biến động số dư và giao dịch sổ cái ví
  getTransactionsByUserId: async (userId: string | number): Promise<PaymentTransaction[]> => {
    const res = await apiClient.get(`/api/v1/wallets/transactions/${userId}`);
    return res.data?.data || res.data || [];
  },

  // Mã VietQR để khách nhận hàng chuyển khoản tiền hàng thay vì trả tiền mặt
  getDeliveryCollectionQr: async (params: {
    orderId: string;
    orderCode: string;
    driverId: number | string;
    businessUserId: string;
    declaredValue: number;
  }): Promise<DeliveryCollectionQrDto> => {
    const res = await apiClient.get('/api/v1/wallets/delivery-collection/qr', { params });
    return res.data?.data || res.data;
  },

  // Kiểm tra khách đã chuyển khoản khớp mã "VEC GIAO {orderCode}" thành công chưa
  getDeliveryCollectionStatus: async (params: {
    orderId: string;
    driverId: number | string;
  }): Promise<DeliveryCollectionStatusDto> => {
    const res = await apiClient.get('/api/v1/wallets/delivery-collection/status', { params });
    return res.data?.data || res.data;
  },
};

/**
 * Tài khoản ngân hàng và lệnh rút.
 *
 * Backend lấy chủ ví từ token; `walletUserId` chỉ cần trong giai đoạn ví tài xế
 * còn khoá theo id hồ sơ Fleet chứ chưa phải id người dùng IAM. Nó vẫn phải qua
 * kiểm tra quyền sở hữu ở server nên không dùng để chạm vào ví người khác được.
 */
export const withdrawalApi = {
  getBankAccounts: async (walletUserId: string | number): Promise<BankAccount[]> => {
    const res = await apiClient.get('/api/v1/wallets/bank-accounts', { params: { walletUserId } });
    return res.data ?? [];
  },

  addBankAccount: async (
    walletUserId: string | number,
    data: { bankCode: string; bankName: string; accountNumber: string; accountHolder: string; isDefault?: boolean },
  ): Promise<BankAccount> => {
    const res = await apiClient.post('/api/v1/wallets/bank-accounts', data, { params: { walletUserId } });
    return res.data;
  },

  setDefaultBankAccount: async (walletUserId: string | number, id: number): Promise<BankAccount> => {
    const res = await apiClient.patch(`/api/v1/wallets/bank-accounts/${id}/default`, undefined, {
      params: { walletUserId },
    });
    return res.data;
  },

  deleteBankAccount: async (walletUserId: string | number, id: number): Promise<void> => {
    await apiClient.delete(`/api/v1/wallets/bank-accounts/${id}`, { params: { walletUserId } });
  },

  getWithdrawals: async (walletUserId: string | number): Promise<WithdrawalRequest[]> => {
    const res = await apiClient.get('/api/v1/wallets/withdrawals', { params: { walletUserId } });
    return res.data ?? [];
  },

  requestWithdrawal: async (
    walletUserId: string | number,
    data: { amount: number; bankAccountId?: number; source?: 'BALANCE' | 'COLLATERAL' },
  ): Promise<WithdrawalRequest> => {
    const res = await apiClient.post('/api/v1/wallets/withdrawals', data, { params: { walletUserId } });
    return res.data;
  },
};
