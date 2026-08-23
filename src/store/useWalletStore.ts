import { create } from 'zustand';
import { CodSettlementQrDto, DriverAdvanceT0, PaymentTransaction, Wallet } from '../types';
import { walletApi } from '../api/walletApi';

interface WalletState {
  wallet: Wallet | null;
  codQrData: CodSettlementQrDto | null;
  transactions: PaymentTransaction[];
  advances: DriverAdvanceT0[];
  isLoading: boolean;
  error: string | null;

  fetchWallet: (userId: string | number, silent?: boolean) => Promise<void>;
  fetchCodQr: (driverId: string | number) => Promise<void>;
  requestAdvanceT0: (data: {
    driverId: number | string;
    manifestId: string;
    manifestCode?: string;
    tripEarnings?: number;
  }) => Promise<DriverAdvanceT0>;
  fetchTransactions: (userId: string | number) => Promise<void>;
  fetchAdvances: (driverId: string | number) => Promise<void>;
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  codQrData: null,
  transactions: [],
  advances: [],
  isLoading: false,
  error: null,

  fetchWallet: async (userId: string | number, silent: boolean = false) => {
    if (!silent) set({ isLoading: true, error: null });
    try {
      const data = await walletApi.getWalletByUserId(userId);
      set({ wallet: data });
    } catch (e: any) {
      console.warn('Lỗi tải thông tin ví:', e);
      set({ error: e.message || 'Không thể tải thông tin ví' });
    } finally {
      if (!silent) set({ isLoading: false });
    }
  },

  fetchCodQr: async (driverId: string | number) => {
    set({ isLoading: true, error: null });
    try {
      const data = await walletApi.getCodSettlementQr(driverId);
      set({ codQrData: data });
    } catch (e: any) {
      console.warn('Lỗi tạo mã QR nộp COD:', e);
      set({ error: e.message || 'Không thể tạo mã VietQR nộp COD' });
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
}));
