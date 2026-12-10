import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStampLines, codesLine, formatVietnamTime } from './evidenceStamp';

// Cùng dữ liệu với EvidenceStampLinesTest bên storage-service: hai bên phải ra y hệt.
test('khớp từng dòng với bản server vẽ', () => {
  assert.deepEqual(
    buildStampLines({
      stopType: 'PICKUP',
      capturedAt: new Date('2026-12-06T07:32:05Z'),
      latitude: 10.77689,
      longitude: 106.70081,
      address: '12 Nguyễn Huệ, Quận 1',
      packageCodes: ['ORD-12-P001', 'ORD-12-P002'],
      orderCode: 'ORD-12',
      driverName: 'Nguyễn Văn A',
      plateNumber: '51C-123.45',
    }),
    [
      'Lấy hàng lúc 14:32:05 06/12/2026',
      'Toạ độ: 10.776890, 106.700810',
      'Địa chỉ: 12 Nguyễn Huệ, Quận 1',
      'Mã đơn-kiện: ORD-12-P001, ORD-12-P002',
      'Tài xế: Nguyễn Văn A',
      'Biển số: 51C-123.45',
    ],
  );
});

test('thiếu dữ liệu thì ghi không xác định và dùng mã đơn', () => {
  const lines = buildStampLines({
    stopType: 'DELIVERY',
    failedDelivery: true,
    capturedAt: new Date('2026-12-06T07:32:05Z'),
    orderCode: 'ORD-9',
    plateNumber: ' ',
  });
  assert.equal(lines[0], 'Giao không thành công lúc 14:32:05 06/12/2026');
  assert.equal(lines[1], 'Toạ độ: không xác định');
  assert.equal(lines[2], 'Địa chỉ: —');
  assert.equal(lines[3], 'Mã đơn: ORD-9');
  assert.equal(lines[5], 'Biển số: —');
});

test('nhiều kiện thì rút gọn, giờ qua nửa đêm sang ngày mới theo giờ Việt Nam', () => {
  assert.equal(codesLine(['A', 'B', 'C', 'D', 'E'], 'X'), 'Mã đơn-kiện: A, B, C (+2 kiện)');
  assert.equal(formatVietnamTime(new Date('2026-12-31T17:05:09Z')), '00:05:09 01/01/2027');
});
