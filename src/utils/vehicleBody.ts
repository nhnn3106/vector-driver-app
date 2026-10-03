/**
 * Đọc loại thùng từ dòng "Loại phương tiện" trên giấy đăng kiểm — cùng quy tắc
 * với iam-service (VehicleBodyTypes): "đông lạnh" → FROZEN, "bảo ôn" → CHILLED,
 * mô tô / xe máy → không nhận. Chỉ để hiển thị trước cho tài xế; server mới là
 * nơi quyết định.
 */
export type VehicleBody = 'NONE' | 'CHILLED' | 'FROZEN' | 'MOTORBIKE';

export function vehicleBodyFromText(vehicleType: string): VehicleBody {
  const text = vehicleType.normalize('NFC').toLowerCase();
  if (text.includes('đông lạnh')) return 'FROZEN';
  if (text.includes('bảo ôn')) return 'CHILLED';
  if (['mô tô', 'xe máy', 'gắn máy', 'motorbike', 'scooter'].some((k) => text.includes(k))) return 'MOTORBIKE';
  return 'NONE';
}

export const REFRIGERATION_LABELS: Record<'CHILLED' | 'FROZEN', string> = {
  CHILLED: 'Xe bảo ôn — nhận hàng mát (0–8°C)',
  FROZEN: 'Xe đông lạnh — nhận hàng đông (≤ −18°C) và hàng mát',
};
