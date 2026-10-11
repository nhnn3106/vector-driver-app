/**
 * Màn bằng chứng (POD) giữ ảnh chụp một lần của điểm dừng lúc mở màn. Khi
 * manifest cập nhật (socket `manifest.updated`) mà điểm dừng đó đã kết thúc ở
 * nơi khác — doanh nghiệp huỷ, điều phối gỡ khỏi chuyến, hay được hoàn tất từ
 * thiết bị/simulator khác — thì màn phải tự thoát thay vì để tài xế đứng chờ
 * bấm một nút không còn tác dụng.
 */
export type ClosedStopReason = 'REMOVED' | 'CANCELED' | 'FINISHED';

const FINISHED_STATUSES = new Set(['COMPLETED', 'SUCCESS', 'FAILED', 'SKIPPED']);

export function closedStopReason(
  manifest: { stops?: { id: string; status?: string | null }[] | null } | null | undefined,
  stopId: string,
): ClosedStopReason | null {
  if (!manifest?.stops) return null;
  const stop = manifest.stops.find((item) => item.id === stopId);
  if (!stop) return 'REMOVED';
  if (stop.status === 'CANCELED') return 'CANCELED';
  if (stop.status && FINISHED_STATUSES.has(stop.status)) return 'FINISHED';
  return null;
}

export function closedStopMessage(reason: ClosedStopReason) {
  return reason === 'FINISHED'
    ? 'Điểm dừng này đã được hoàn tất (hoặc báo không giao được) từ nơi khác. Quay về trang chủ để xem công việc tiếp theo.'
    : 'Đơn hàng vừa được cập nhật (có thể đã được yêu cầu hoàn hàng). Vui lòng quay về trang chủ để xem công việc mới nhất.';
}
