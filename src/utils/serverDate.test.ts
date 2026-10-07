import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseServerDate } from './serverDate';
import { summarizeOrderLedger } from './walletLedger';

test('LocalDateTime không múi giờ từ service Java được hiểu là UTC', () => {
  assert.equal(parseServerDate('2026-10-05T09:11:37.136418').toISOString(), '2026-10-05T09:11:37.136Z');
  assert.equal(parseServerDate('2026-10-05 09:11:37').toISOString(), '2026-10-05T09:11:37.000Z');
});

test('chuỗi đã có Z hoặc offset giữ nguyên', () => {
  assert.equal(parseServerDate('2026-10-05T09:11:37Z').toISOString(), '2026-10-05T09:11:37.000Z');
  assert.equal(parseServerDate('2026-10-05T16:11:37+07:00').toISOString(), '2026-10-05T09:11:37.000Z');
});

const tx = (id: number, transactionType: string, amount: number, description: string) =>
  ({ id, transactionType, amount, description, createdAt: `2026-10-05T09:0${id}:00`, status: 'SUCCESS' }) as any;

test('đơn hoàn hàng gắn nhãn "Hoàn hàng" thay vì đoán COD / Trả trước', () => {
  const summary = summarizeOrderLedger([
    tx(1, 'DRIVER_ESCROW_HOLD', 300000, 'Giữ escrow lấy hàng đơn ORD-17170-3DD5-P001'),
    tx(2, 'DRIVER_ESCROW_REFUND', 300000, 'Hoàn escrow huỷ/hoàn tất trả hàng đơn ORD-17170-3DD5'),
    tx(3, 'NET_PAYOUT', 29700, 'Thực nhận đơn ORD-17170-3DD5 (hoàn hàng) sau cấn trừ (cước gộp 33.000 đ, phí nền tảng 10% -3.300 đ)'),
  ]);
  assert.equal(summary.paymentLabel, 'Hoàn hàng');
  assert.equal(summary.earning, 29700);
});

test('đơn trả trước giao thành công vẫn là "Trả trước"', () => {
  const summary = summarizeOrderLedger([
    tx(1, 'DRIVER_ESCROW_HOLD', 300000, 'Giữ escrow lấy hàng đơn ORD-1-P001'),
    tx(2, 'DRIVER_ESCROW_REFUND', 300000, 'Hoàn ký quỹ tiền hàng đơn ORD-1'),
    tx(3, 'NET_PAYOUT', 19800, 'Thực nhận đơn ORD-1 sau cấn trừ (cước gộp 22.000 đ, phí nền tảng 10% -2.200 đ)'),
  ]);
  assert.equal(summary.paymentLabel, 'Trả trước');
});
