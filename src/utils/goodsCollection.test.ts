import assert from 'node:assert/strict';
import { test } from 'node:test';
import { goodsToCollect } from './goodsCollection';

test('dùng codAmount của server cho cả COD lẫn PREPAID', () => {
  assert.equal(goodsToCollect({ codAmount: '500000.00' }, 1_250_000, true), 500_000);
  assert.equal(goodsToCollect({ codAmount: 300_000 }, 300_000, false), 300_000);
  assert.equal(goodsToCollect({ codAmount: 0 }, 300_000, true), 0);
});

test('điểm dừng cũ (null) theo luật cũ', () => {
  assert.equal(goodsToCollect({ codAmount: null }, 200_000, true), 200_000);
  assert.equal(goodsToCollect({}, 200_000, false), 0);
});

test('chặn trong [0, giá khai]', () => {
  assert.equal(goodsToCollect({ codAmount: -5 }, 200_000, false), 0);
  assert.equal(goodsToCollect({ codAmount: 999_999 }, 200_000, false), 200_000);
});
