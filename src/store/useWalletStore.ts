import { create } from 'zustand';
import { BankAccount, DriverAdvanceT0, PaymentTransaction, Wallet, WalletDepositQrDto, WithdrawalRequest } from '../types';
import { walletApi, withdrawalApi } from '../api/walletApi';

interface WalletState {
  wallet: Wallet | null;
  collateralQrData: WalletDepositQrDto | null;
  transactions: PaymentTransaction[];
  advances: DriverAdvanceT0[];
  bankAccounts: BankAccount[];
  withdrawals: WithdrawalRequest[];
  isLoading: boolean;
  error: string | null;

  fetchWallet: (userId: string | number, silent?: boolean) => Promise<void>;
  fetchCollateralQr: (userId: string | number, suggestedAmount?: number) => Promise<void>;
  requestAdvanceT0: (data: {
    driverId: number | string;
    manifestId: string;
    manifestCode?: string;
    tripEarnings?: number;
  }) => Promise<DriverAdvanceT0>;
  fetchTransactions: (userId: string | number) => Promise<void>;
  fetchAdvances: (driverId: string | number) => Promise<void>;
  fetchBankAccounts: (walletUserId: string | number) => Promise<void>;
  addBankAccount: (
    walletUserId: string | number,
    data: { bankCode: string; bankName: string; accountNumber: string; accountHolder: string },
  ) => Promise<BankAccount>;
  fetchWithdrawals: (walletUserId: string | number) => Promise<void>;
  requestWithdrawal: (
    walletUserId: string | number,
    data: { amount: number; bankAccountId?: number },
  ) => Promise<WithdrawalRequest>;
}

/**
 * payment-service trả lý do cụ thể trong body ("còn nợ COD", "số dư không đủ").
 * Lấy đúng thông điệp đó thay vì báo "Request failed with status code 409".
 */
function serverMessage(error: any, fallback: string): string {
  return error?.response?.data?.message || error?.message || fallback;
}

/**
 * Wifi/4G chập chờn khiến request rớt mà không có response (AxiosError:
 * Network Error) — giống hệt kiểu mất kết nối mà socket.io tự reconnect
 * được. REST thì không tự retry nên poll ví hay báo lỗi giả trong lúc mạng
 * chỉ gián đoạn 1-2s rồi tự phục hồi. Thử lại đúng 1 lần cho riêng lỗi mất
 * kết nối (không có e.response); lỗi có response (401/409/...) thì ném ngay.
 */
async function fetchWalletWithRetry(userId: string | number) {
  try {
    return await walletApi.getWalletByUserId(userId);
  } catch (e: any) {
    if (e?.response) throw e;
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return await walletApi.getWalletByUserId(userId);
  }
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  collateralQrData: null,
  transactions: [],
  advances: [],
  bankAccounts: [],
  withdrawals: [],
  isLoading: false,
  error: null,

  fetchWallet: async (userId: string | number, silent: boolean = false) => {
    if (!silent) set({ isLoading: true, error: null });
    try {
      const data = await fetchWalletWithRetry(userId);
      set({ wallet: data });
    } catch (e: any) {
      console.warn('Lỗi tải thông tin ví:', e);
      set({ error: e.message || 'Không thể tải thông tin ví' });
    } finally {
      if (!silent) set({ isLoading: false });
    }
  },

  fetchCollateralQr: async (userId: string | number, suggestedAmount?: number) => {
    set({ isLoading: true, error: null });
    try {
      const data = await walletApi.getCollateralDepositQr(userId, suggestedAmount);
      set({ collateralQrData: data });
    } catch (e: any) {
      console.warn('Lỗi tạo mã QR nạp ký quỹ:', e);
      set({ error: e.message || 'Không thể tạo mã VietQR nạp ký quỹ' });
    } finally {
      set({ isLoading: false });
    }
  },

  requestAdvanceT0: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const res = await walletApi.requestAdvanceT0(data);
      // Refresh wallet & transactions immediately
      await get().fetchWallet(data.driverId, true);
      await get().fetchTransactions(data.driverId);
      return res;
    } catch (e: any) {
      console.warn('Lỗi ứng tiền cước T+0:', e);
      set({ error: e.message || 'Lỗi yêu cầu ứng tiền cước' });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  fetchTransactions: async (userId: string | number) => {
    try {
      const list = await walletApi.getTransactionsByUserId(userId);
      set({ transactions: list });
    } catch (e: any) {
      console.warn('Lỗi tải lịch sử giao dịch:', e);
    }
  },

  fetchAdvances: async (driverId: string | number) => {
    try {
      const list = await walletApi.getAdvancesByDriverId(driverId);
      set({ advances: list });
    } catch (e: any) {
      console.warn('Lỗi tải lịch sử ứng cước:', e);
    }
  },

  fetchBankAccounts: async (walletUserId: string | number) => {
    try {
      const list = await withdrawalApi.getBankAccounts(walletUserId);
      set({ bankAccounts: list });
    } catch (e: any) {
      console.warn('Lỗi tải tài khoản ngân hàng:', e);
    }
  },

  addBankAccount: async (walletUserId, data) => {
    set({ isLoading: true, error: null });
    try {
      const account = await withdrawalApi.addBankAccount(walletUserId, data);
      await get().fetchBankAccounts(walletUserId);
      return account;
    } catch (e: any) {
      const message = serverMessage(e, 'Không thêm được tài khoản ngân hàng');
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ isLoading: false });
    }
  },

  fetchWithdrawals: async (walletUserId: string | number) => {
    try {
      const list = await withdrawalApi.getWithdrawals(walletUserId);
      set({ withdrawals: list });
    } catch (e: any) {
      console.warn('Lỗi tải lịch sử rút tiền:', e);
    }
  },

  requestWithdrawal: async (walletUserId, data) => {
    set({ isLoading: true, error: null });
    try {
      const request = await withdrawalApi.requestWithdrawal(walletUserId, data);
      // Số dư khả dụng giảm ngay khi tạo lệnh nên phải nạp lại ví.
      await get().fetchWallet(walletUserId, true);
      await get().fetchWithdrawals(walletUserId);
      return request;
    } catch (e: any) {
      const message = serverMessage(e, 'Không tạo được lệnh rút tiền');
      set({ error: message });
      throw new Error(message);
    } finally {
      set({ isLoading: false });
    }
  },
}));
