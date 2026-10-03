import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleBodyFromText } from './vehicleBody';

test('đọc loại thùng từ dòng "Loại phương tiện"', () => {
  assert.equal(vehicleBodyFromText('Ô tô tải (đông lạnh)'), 'FROZEN');
  assert.equal(vehicleBodyFromText('Ô tô tải (Bảo ôn)'), 'CHILLED');
  assert.equal(vehicleBodyFromText('Ô tô tải (thùng kín)'), 'NONE');
  assert.equal(vehicleBodyFromText(''), 'NONE');
});

test('nhận ra xe máy, kể cả chữ có dấu dạng tổ hợp', () => {
  assert.equal(vehicleBodyFromText('Mô tô hai bánh'), 'MOTORBIKE');
  assert.equal(vehicleBodyFromText('Xe máy'.normalize('NFD')), 'MOTORBIKE');
});
