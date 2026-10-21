import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pricingButtonLabel, pricingSectionOf } from './pricingNotice';

test('thông báo đổi bảng giá mở mục bảng giá ở mọi mốc', () => {
  for (const stage of ['SCHEDULED', 'REMINDER', 'APPLIED', 'CANCELED']) {
    assert.equal(pricingSectionOf({ type: 'PRICING_CHANGE', data: { kind: 'PRICING_CHANGE', scope: 'PRICING', stage } }), 'pricing');
  }
  assert.equal(pricingButtonLabel('pricing'), 'Xem bảng giá cước');
});

test('thông báo đổi ưu đãi & phí theo hạng mở mục phí nền tảng theo hạng', () => {
  assert.equal(pricingSectionOf({ type: 'PRICING_CHANGE', data: { scope: 'FEE_POLICY', stage: 'APPLIED' } }), 'tiers');
  // Push chỉ mang data (không có type): vẫn nhận ra qua data.kind.
  assert.equal(pricingSectionOf({ data: { kind: 'PRICING_CHANGE', scope: 'FEE_POLICY' } }), 'tiers');
  assert.equal(pricingButtonLabel('tiers'), 'Xem phí nền tảng theo hạng');
});

test('thông báo khác không có mục bảng giá', () => {
  assert.equal(pricingSectionOf({ type: 'WALLET_TRANSACTION', data: {} }), null);
  assert.equal(pricingSectionOf(null), null);
});
