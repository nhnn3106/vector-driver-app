/**
 * Khối chữ đóng lên ảnh bằng chứng. Ảnh THẬT do storage-service vẽ
 * (EvidenceStampLines.java) từ dữ liệu của chính các service; app chỉ dựng bản
 * xem trước theo đúng thứ tự và câu chữ đó — sửa một bên thì sửa cả bên kia.
 */

export type StampStopType = 'PICKUP' | 'DELIVERY' | 'RETURN';

export interface StampInfo {
  stopType: StampStopType;
  failedDelivery?: boolean;
  capturedAt: Date;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  packageCodes?: string[] | null;
  orderCode?: string | null;
  driverName?: string | null;
  plateNumber?: string | null;
}

/** Thông tin chụp lưu kèm bản ghi outbox, gửi cho server lúc đóng dấu. */
export interface CaptureMeta {
  capturedAt: string;
  latitude?: number;
  longitude?: number;
}

const MAX_CODES_SHOWN = 3;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

/** HH:mm:ss dd/MM/yyyy giờ Việt Nam (UTC+7, không có giờ mùa hè) — không phụ thuộc Intl. */
export function formatVietnamTime(date: Date): string {
  const t = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())} ` +
    `${pad(t.getUTCDate())}/${pad(t.getUTCMonth() + 1)}/${t.getUTCFullYear()}`;
}

export function stampTitle(stopType: StampStopType, failedDelivery?: boolean): string {
  if (failedDelivery) return 'Giao không thành công';
  if (stopType === 'PICKUP') return 'Lấy hàng';
  if (stopType === 'RETURN') return 'Hoàn hàng';
  return 'Giao hàng';
}

const orDash = (value?: string | null) => (value && value.trim() ? value.trim() : '—');

export function codesLine(codes?: string[] | null, orderCode?: string | null): string {
  const present = (codes ?? []).filter((code) => code && code.trim());
  if (present.length === 0) return `Mã đơn: ${orDash(orderCode)}`;
  let shown = present.slice(0, MAX_CODES_SHOWN).join(', ');
  if (present.length > MAX_CODES_SHOWN) shown += ` (+${present.length - MAX_CODES_SHOWN} kiện)`;
  return `Mã đơn-kiện: ${shown}`;
}

export function buildStampLines(info: StampInfo): string[] {
  const hasCoords = Number.isFinite(info.latitude) && Number.isFinite(info.longitude);
  return [
    `${stampTitle(info.stopType, info.failedDelivery)} lúc ${formatVietnamTime(info.capturedAt)}`,
    `Toạ độ: ${hasCoords ? `${info.latitude!.toFixed(6)}, ${info.longitude!.toFixed(6)}` : 'không xác định'}`,
    `Địa chỉ: ${orDash(info.address)}`,
    codesLine(info.packageCodes, info.orderCode),
    `Tài xế: ${orDash(info.driverName)}`,
    `Biển số: ${orDash(info.plateNumber)}`,
  ];
}
