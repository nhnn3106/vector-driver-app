/**
 * Nhãn theo loại điểm dừng cho màn lộ trình. Chặng RETURN (hoàn hàng về điểm
 * lấy sau khi giao thất bại) từng dùng nhầm nhãn của điểm giao — tài xế đọc
 * "Xác Nhận Đã Đến Điểm Giao" trong khi đang chở hàng về trả người gửi.
 */
export type StopKind = 'PICKUP' | 'DELIVERY' | 'RETURN' | string;

export const stopHeading = (stopType: StopKind) =>
  stopType === 'PICKUP' ? 'ĐANG ĐẾN ĐIỂM LẤY HÀNG' : stopType === 'RETURN' ? 'ĐANG ĐẾN ĐIỂM HOÀN HÀNG' : 'ĐANG ĐẾN ĐIỂM GIAO';

/** Động từ ngắn ở dòng "Tiếp theo: Trạm #n (lấy/giao/hoàn)". */
export const stopVerb = (stopType: StopKind) =>
  stopType === 'PICKUP' ? 'lấy' : stopType === 'RETURN' ? 'hoàn' : 'giao';

export const stopActionLabel = (stopType: StopKind, hasArrived: boolean) => {
  if (hasArrived) {
    return stopType === 'PICKUP'
      ? 'Chụp Bằng Chứng Lấy Hàng'
      : stopType === 'RETURN'
        ? 'Chụp Bằng Chứng Hoàn Hàng'
        : 'Chụp Bằng Chứng Giao Hàng';
  }
  return stopType === 'PICKUP'
    ? 'Xác Nhận Đã Đến Điểm Lấy'
    : stopType === 'RETURN'
      ? 'Xác Nhận Đã Đến Điểm Hoàn Hàng'
      : 'Xác Nhận Đã Đến Điểm Giao';
};
