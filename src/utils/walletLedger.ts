import { PaymentTransaction } from '../types';
import { parseServerDate } from './serverDate';
import { formatVnd } from './money';

/**
 * Diễn giải các bút toán ví của MỘT đơn thành thứ tài xế đọc được.
 *
 * Bút toán gốc bên payment-service là sổ kế toán, không phải biến động số dư:
 * - DRIVER_ESCROW_HOLD trừ số dư khả dụng lúc nhận chuyến (trạng thái PENDING
 *   mãi mãi, backend không cập nhật lại khi tất toán).
 * - DRIVER_ESCROW_REMITTED (đơn COD thu tiền mặt) chỉ chuyển khoản ký quỹ đang
 *   giữ sang doanh nghiệp — số dư đã bị trừ từ lúc giữ, hiện thêm "-" là trừ 2 lần.
 * - Đơn COD không có bút toán cộng cước: tài xế đã cầm tiền mặt phí ship, ví
 *   chỉ bị trừ phần phí nền tảng. Thu nhập thật nằm trong mô tả của
 *   PLATFORM_FEE_DEDUCTION (CashflowAllocationService#settleCodCashFare).
 */

export type LedgerLineTone = 'credit' | 'debit' | 'neutral';

export interface LedgerLine {
  key: string;
  label: string;
  note?: string;
  amount: number;
  /** credit/debit = đổi số dư khả dụng; neutral = chỉ để đối chiếu. */
  tone: LedgerLineTone;
}

export interface OrderLedgerSummary {
  orderCode?: string;
  paymentLabel: 'COD' | 'Trả trước' | 'Hoàn hàng' | null;
  /** Phần tài xế được hưởng cho đơn này; null khi chưa tất toán. */
  earning: number | null;
  /** Thu nhập đã nằm sẵn trong tiền mặt tài xế cầm (đơn COD). */
  earningInCash: boolean;
  /** Tổng tiền mặt tài xế đã thu từ khách (đơn COD tiền mặt). */
  cashCollected: number | null;
  /** Tổng biến động số dư khả dụng của ví do đơn này. */
  walletDelta: number;
  lines: LedgerLine[];
  settled: boolean;
  latestAt: string;
}

const ORDER_CODE_RE = /ORD-[A-Z0-9]+(?:-[A-Z0-9]+)*/i;

/** Số kiểu vi-VN trong mô tả backend ("13.000", "10,5") → number. */
const parseVnd = (raw?: string): number | null => {
  if (!raw) return null;
  const value = Number(raw.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : null;
};

const match = (text: string | undefined, re: RegExp) => (text ? text.match(re)?.[1] : undefined);

export const extractOrderCode = (tx: PaymentTransaction): string | undefined =>
  tx.description?.match(ORDER_CODE_RE)?.[0];

export { formatVnd };

export const summarizeOrderLedger = (items: PaymentTransaction[]): OrderLedgerSummary => {
  const sorted = [...items].sort(
    (a, b) => parseServerDate(a.createdAt).getTime() - parseServerDate(b.createdAt).getTime(),
  );
  const orderCode = sorted.map(extractOrderCode).find(Boolean);
  const byType = (type: string) => sorted.filter((tx) => tx.transactionType === type);
  const sum = (txs: PaymentTransaction[]) => txs.reduce((total, tx) => total + Number(tx.amount || 0), 0);

  const holds = byType('DRIVER_ESCROW_HOLD');
  const refunds = byType('DRIVER_ESCROW_REFUND');
  const remits = byType('DRIVER_ESCROW_REMITTED');
  const feeDeductions = byType('PLATFORM_FEE_DEDUCTION');
  const netPayouts = byType('NET_PAYOUT');
  const loanRepayments = byType('MARGIN_LOAN_REPAYMENT');

  const lines: LedgerLine[] = [];
  let walletDelta = 0;

  holds.forEach((tx) => {
    const resolved = refunds.length > 0 || remits.length > 0;
    lines.push({
      key: `${tx.id}`,
      label: 'Giữ ký quỹ tiền hàng',
      note: resolved ? 'Lúc nhận chuyến' : 'Đang giữ đến khi giao xong',
      amount: tx.amount,
      tone: 'debit',
    });
    walletDelta -= tx.amount;
  });

  refunds.forEach((tx) => {
    lines.push({
      key: `${tx.id}`,
      label: 'Hoàn ký quỹ tiền hàng',
      note: /chuyển khoản/i.test(tx.description || '')
        ? 'Khách đã chuyển khoản tiền hàng'
        : /huỷ|hủy|trả hàng/i.test(tx.description || '')
          ? 'Đơn huỷ / đã trả hàng'
          : 'Giao hàng thành công',
      amount: tx.amount,
      tone: 'credit',
    });
    walletDelta += tx.amount;
  });

  remits.forEach((tx) => {
    lines.push({
      key: `${tx.id}`,
      label: 'Ký quỹ nộp thay tiền hàng',
      note: 'Chuyển cho doanh nghiệp, bạn giữ tiền mặt khách trả',
      amount: tx.amount,
      tone: 'neutral',
    });
  });

  // Đơn COD: cước nằm trong tiền mặt, ví chỉ bị trừ phí nền tảng.
  let codEarning: number | null = null;
  let codShippingCash: number | null = null;
  feeDeductions.forEach((tx) => {
    const percent = match(tx.description, /phí ([\d.,]+)%/);
    codShippingCash = parseVnd(match(tx.description, /phí ship ([\d.]+) đ/));
    codEarning = parseVnd(match(tx.description, /thực nhận ([\d.]+) đ/));
    lines.push({
      key: `${tx.id}`,
      label: percent ? `Phí nền tảng ${percent}%` : 'Phí nền tảng',
      note: codShippingCash !== null ? `Trên phí ship ${formatVnd(codShippingCash)} đã thu tiền mặt` : undefined,
      amount: tx.amount,
      tone: 'debit',
    });
    walletDelta -= tx.amount;
  });

  netPayouts.forEach((tx) => {
    const gross = parseVnd(match(tx.description, /cước gộp ([\d.]+) đ/));
    const percent = match(tx.description, /phí nền tảng ([\d.,]+)%/);
    const fee = parseVnd(match(tx.description, /phí nền tảng [\d.,]+% -([\d.]+) đ/));
    lines.push({
      key: `${tx.id}`,
      label: 'Cước chuyến vào ví',
      note: gross !== null && fee !== null
        ? `Cước ${formatVnd(gross)} − phí nền tảng ${percent}% ${formatVnd(fee)}`
        : undefined,
      amount: tx.amount,
      tone: 'credit',
    });
    walletDelta += tx.amount;
  });

  loanRepayments.forEach((tx) => {
    lines.push({
      key: `${tx.id}`,
      label: 'Cấn trừ nợ vay ký quỹ',
      note: 'Trừ thẳng từ cước, dư nợ vay đã giảm',
      amount: tx.amount,
      tone: 'neutral',
    });
  });

  // Loại khác gắn với đơn (hiếm) — vẫn hiện, không bỏ sót tiền.
  const known = new Set([
    'DRIVER_ESCROW_HOLD', 'DRIVER_ESCROW_REFUND', 'DRIVER_ESCROW_REMITTED',
    'PLATFORM_FEE_DEDUCTION', 'NET_PAYOUT', 'MARGIN_LOAN_REPAYMENT',
    'DRIVER_ESCROW_CLAIM_CONSUMED',
  ]);
  // Ký quỹ đang giữ dùng để đền kiện mất: không đổi số dư khả dụng.
  sorted.filter((tx) => tx.transactionType === 'DRIVER_ESCROW_CLAIM_CONSUMED').forEach((tx) => {
    lines.push({
      key: `${tx.id}`,
      label: 'Ký quỹ dùng đền kiện mất',
      note: tx.description || undefined,
      amount: tx.amount,
      tone: 'neutral',
    });
  });
  sorted.filter((tx) => !known.has(tx.transactionType)).forEach((tx) => {
    const credit = CREDIT_TYPES.has(tx.transactionType);
    lines.push({
      key: `${tx.id}`,
      label: tx.description || tx.transactionType,
      amount: tx.amount,
      tone: credit ? 'credit' : 'debit',
    });
    walletDelta += credit ? tx.amount : -tx.amount;
  });

  const isCod = feeDeductions.length > 0 || remits.length > 0;
  const prepaidEarning = netPayouts.length > 0 || loanRepayments.length > 0
    ? sum(netPayouts) + sum(loanRepayments)
    : null;
  const earning = isCod ? codEarning : prepaidEarning;
  const cashCollected = remits.length > 0 || codShippingCash !== null
    ? sum(remits) + (codShippingCash ?? 0)
    : null;

  // Đơn hoàn hàng (giao không thành công): COD hay trả trước đều chỉ có giữ/hoàn ký quỹ
  // + NET_PAYOUT phía tài xế, nên payment-service ghi "(hoàn hàng)" vào mô tả cước.
  const isReturned = netPayouts.some((tx) => /\(hoàn hàng\)/i.test(tx.description || ''));

  return {
    orderCode,
    paymentLabel: isReturned
      ? 'Hoàn hàng'
      : isCod ? 'COD' : netPayouts.length > 0 || refunds.length > 0 ? 'Trả trước' : null,
    earning,
    earningInCash: isCod,
    cashCollected,
    walletDelta,
    lines,
    settled: earning !== null || refunds.length > 0 || remits.length > 0,
    latestAt: sorted[sorted.length - 1]?.createdAt,
  };
};

// Khớp đúng CREDIT_TYPES bên payment-service (PaymentTransactionNotifyListener).
export const CREDIT_TYPES = new Set([
  'DEPOSIT',
  'COLLATERAL_DEPOSIT',
  'REFUND',
  'DRIVER_ESCROW_REFUND',
  'GROSS_EARNING',
  'NET_PAYOUT',
  'MARGIN_LOAN_DISBURSEMENT',
  'ADVANCE_T0_DISBURSEMENT',
  'SHIPPING_FEE_PAYOUT',
]);

/** Nhãn dễ hiểu cho giao dịch không gắn đơn. */
export const TRANSACTION_LABELS: Record<string, string> = {
  DEPOSIT: 'Nạp tiền vào ví',
  WITHDRAWAL: 'Rút tiền về ngân hàng',
  ADVANCE_T0_DISBURSEMENT: 'Ứng cước T+0',
  MARGIN_LOAN_DISBURSEMENT: 'Giải ngân vay ký quỹ',
  MARGIN_LOAN_REPAYMENT: 'Trả nợ vay ký quỹ',
  REFUND: 'Hoàn tiền',
  PAYMENT: 'Thanh toán',
  PARCEL_CLAIM_DEDUCTION: 'Trừ tiền đền kiện mất',
  PARCEL_CLAIM_FARE_CLAWBACK: 'Trừ lại cước kiện mất',
  DRIVER_ESCROW_CLAIM_CONSUMED: 'Ký quỹ dùng đền kiện mất',
};

export const STATUS_LABELS: Record<string, string> = {
  SUCCESS: 'Thành công',
  PENDING: 'Đang xử lý',
  FAILED: 'Thất bại',
  REVERSED: 'Đã hoàn',
  CANCELLED: 'Đã huỷ',
};
