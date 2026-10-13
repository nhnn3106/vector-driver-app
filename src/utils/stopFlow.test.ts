import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stopActionLabel, stopHeading, stopVerb } from './stopLabels';
import { closedStopMessage, closedStopReason } from './stopState';
import { showAlert } from './crossAlert';

test('chặng hoàn hàng có nhãn hoàn hàng, không dùng nhãn điểm giao', () => {
  assert.equal(stopActionLabel('RETURN', false), 'Xác Nhận Đã Đến Điểm Hoàn Hàng');
  assert.equal(stopActionLabel('RETURN', true), 'Chụp Bằng Chứng Hoàn Hàng');
  assert.equal(stopHeading('RETURN'), 'ĐANG ĐẾN ĐIỂM HOÀN HÀNG');
  assert.equal(stopVerb('RETURN'), 'hoàn');
});

test('nhãn lấy/giao giữ nguyên', () => {
  assert.equal(stopActionLabel('PICKUP', false), 'Xác Nhận Đã Đến Điểm Lấy');
  assert.equal(stopActionLabel('DELIVERY', false), 'Xác Nhận Đã Đến Điểm Giao');
  assert.equal(stopActionLabel('DELIVERY', true), 'Chụp Bằng Chứng Giao Hàng');
  assert.equal(stopActionLabel('PICKUP', true), 'Chụp Bằng Chứng Lấy Hàng');
});

test('màn POD nhận ra điểm dừng đã kết thúc ở nơi khác', () => {
  const manifest = (status: string) => ({ stops: [{ id: 's1', status }, { id: 's2', status: 'PENDING' }] });
  assert.equal(closedStopReason(manifest('ARRIVED'), 's1'), null);
  assert.equal(closedStopReason(manifest('COMPLETED'), 's1'), 'FINISHED');
  assert.equal(closedStopReason(manifest('FAILED'), 's1'), 'FINISHED');
  assert.equal(closedStopReason(manifest('CANCELED'), 's1'), 'CANCELED');
  assert.equal(closedStopReason({ stops: [{ id: 's2', status: 'PENDING' }] }, 's1'), 'REMOVED');
  // Event không kèm danh sách điểm dừng thì không kết luận gì.
  assert.equal(closedStopReason({}, 's1'), null);
  assert.match(closedStopMessage('FINISHED'), /hoàn tất/);
});

test('bản web: hiện hộp thoại trình duyệt rồi chạy nút xác nhận; bản native giữ Alert', () => {
  const calls: string[] = [];
  const env = (platform: string) => ({
    platform,
    nativeAlert: (title: string) => calls.push(`native:${title}`),
    webAlert: (text: string) => calls.push(`web:${text.split('\n')[0]}`),
  });

  showAlert(env('web'), 'Đã gửi báo cáo', 'Tai nạn đã được ghi nhận.', [{ text: 'Đã hiểu', onPress: () => calls.push('home') }]);
  showAlert(env('ios'), 'Đã gửi báo cáo', 'Tai nạn đã được ghi nhận.', [{ text: 'Đã hiểu', onPress: () => calls.push('home') }]);

  assert.deepEqual(calls, ['web:Đã gửi báo cáo', 'home', 'native:Đã gửi báo cáo']);
});
