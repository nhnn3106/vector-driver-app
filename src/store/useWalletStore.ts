import { create } from 'zustand';
import { BankAccount, DriverAdvanceT0, PaymentTransaction, Wallet, WalletDepositQrDto, WithdrawalRequest } from '../types';
import { walletApi, withdrawalApi } from '../api/walletApi';

/**
 * Một lần biến động số dư vừa phát hiện được, để WalletWidget ở trang chủ
 * chạy hoạt ảnh +/-.
 *
 * Mốc so sánh đặt ở store chứ không phải useRef trong component: widget bị
 * unmount/mount lại mỗi lần đổi tab, đăng nhập lại hay Fast Refresh, nên mốc
 * so sánh cục bộ sẽ bị reset và nuốt mất đúng biến động cần báo.
 */
export interface WalletPulse {
  id: number;
  /** Luôn dương; dấu nằm ở isCredit. */
  amount: number;
  isCredit: boolean;
  /** BALANCE = số dư khả dụng, DEPOSIT = ký quỹ (thế chấp). */
  scope: 'BALANCE' | 'DEPOSIT';
  at: number;
}

interface WalletState {
  wallet: Wallet | null;
  pulse: WalletPulse | null;
  collateralQrData: WalletDepositQrDto | null;
  transactions: PaymentTransaction[];
  advances: DriverAdvanceT0[];
  bankAccounts: BankAccount[];
  withdrawals: WithdrawalRequest[];
  isLoading: boolean;
  error: string | null;

  fetchWallet: (userId: string | number, silent?: boolean) => Promise<void>;
  watchWalletChange: (userId: string | number) => void;
  clearPulse: (id: number) => void;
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
    data: { amount: number; bankAccountId?: number; source?: 'BALANCE' | 'COLLATERAL' },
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

let pulseSeq = 0;
/** Thời điểm biến động gần nhất; giữ ngoài store vì `clearPulse` xoá pulse rất sớm. */
let lastPulseAt = 0;

/**
 * Sau khi tài xế nhận đơn (hay cập nhật chặng), tiền chỉ thực sự rời ví ở cuối
 * một chuỗi bất đồng bộ: dispatcher-service → order-service (ASSIGNED) →
 * payment-service (`holdDriverEscrow`), thường mất 1-3s. Chờ vòng poll 20s thì
 * hoạt ảnh trừ tiền hiện ra rất trễ so với lúc bấm nhận đơn, nên dò dồn dập
 * trong ~14s rồi dừng ngay khi thấy biến động.
 */
const WATCH_DELAYS_MS = [700, 1500, 2600, 4000, 6000, 9000, 13500];
let watchTimers: ReturnType<typeof setTimeout>[] = [];

function stopWatch() {
  watchTimers.forEach(clearTimeout);
  watchTimers = [];
}

/** payment-service trả BigDecimal, axios có thể giao lại dưới dạng chuỗi. */
function num(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value) : (value as number);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Mốc so sánh của lần đọc ví gần nhất. Để ngoài store vì phải cập nhật ngay
 * lúc dữ liệu về: WalletWidget và WalletScreen cùng poll, hai request chồng
 * nhau sẽ cùng đọc `state.wallet` cũ và cùng báo một biến động hai lần.
 */
let lastSnapshot: { userId: string; balance: number; deposit: number } | null = null;

/**
 * So ví vừa đọc với mốc gần nhất để tìm biến động đáng báo.
 *
 * Ký quỹ (`depositBalance`) phải so riêng chứ không gộp vào `balance`:
 * nạp thế chấp chỉ cộng `depositBalance`, còn giữ/hoàn ký quỹ tiền hàng thì
 * chuyển qua lại giữa `balance` và `holdBalance`. Chỉ nhìn `balance` như
 * trước thì hoạt ảnh không bao giờ chạy cho luồng nạp thế chấp.
 */
function diffPulse(next: Wallet): WalletPulse | null {
  const snapshot = {
    userId: String(next.userId),
    balance: num(next.balance),
    deposit: num(next.depositBalance),
  };
  const prev = lastSnapshot;
  lastSnapshot = snapshot;

  // Lần đọc đầu tiên chỉ để lấy mốc; đổi tài xế không phải biến động số dư.
  if (!prev || prev.userId !== snapshot.userId) return null;

  const balanceDelta = snapshot.balance - prev.balance;
  const depositDelta = snapshot.deposit - prev.deposit;
  const [delta, scope]: [number, WalletPulse['scope']] =
    Math.abs(balanceDelta) >= Math.abs(depositDelta)
      ? [balanceDelta, 'BALANCE']
      : [depositDelta, 'DEPOSIT'];

  // Dưới 1đ chỉ là sai số làm tròn của BigDecimal, không đáng báo.
  if (Math.abs(delta) < 1) return null;

  lastPulseAt = Date.now();
  return { id: ++pulseSeq, amount: Math.abs(delta), isCredit: delta > 0, scope, at: lastPulseAt };
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  pulse: null,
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
      const pulse = diffPulse(data);
      set(pulse ? { wallet: data, pulse } : { wallet: data });
    } catch (e: any) {
      console.warn('Lỗi tải thông tin ví:', e);
      set({ error: e.message || 'Không thể tải thông tin ví' });
    } finally {
      if (!silent) set({ isLoading: false });
    }
  },

  watchWalletChange: (userId: string | number) => {
    stopWatch();
    const startedAt = Date.now();
    watchTimers = WATCH_DELAYS_MS.map((delay) =>
      setTimeout(async () => {
        if (lastPulseAt >= startedAt) return stopWatch();
        await get().fetchWallet(userId, true);
        if (lastPulseAt >= startedAt) stopWatch();
      }, delay),
    );
  },

  clearPulse: (id: number) => {
    if (get().pulse?.id === id) set({ pulse: null });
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
