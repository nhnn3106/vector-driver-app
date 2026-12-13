/**
 * Tiền hàng tài xế thu ở một điểm giao. Server (dispatcher) tính sẵn
 * `stop.codAmount` = giá khai các kiện chưa "Đã thanh toán", áp dụng cho cả
 * đơn COD lẫn PREPAID. Điểm dừng tạo trước khi có cột này (null) thì theo luật
 * cũ: đơn COD thu đủ giá khai, đơn PREPAID không thu.
 */
export function goodsToCollect(
  stop: { codAmount?: number | string | null },
  declaredValue: number,
  isCod: boolean,
): number {
  if (stop.codAmount !== undefined && stop.codAmount !== null && stop.codAmount !== '') {
    const value = Number(stop.codAmount);
    if (Number.isFinite(value)) return Math.min(Math.max(value, 0), declaredValue > 0 ? declaredValue : value);
  }
  return isCod ? declaredValue : 0;
}
