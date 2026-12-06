import { apiClient } from '../api/client';
import type { CaptureMeta } from '../utils/evidenceStamp';

/**
 * Toạ độ đóng lên ảnh lấy từ location-service, KHÔNG lấy GPS của máy: ở bản
 * preview-sim / web, driver-simulator mới là nguồn vị trí và nó ghi thẳng vào
 * location-service, nên đọc từ đó thì cả bản thật lẫn bản sim đều đúng.
 * Mất mạng hoặc chưa có vị trí thì bỏ trống (ảnh ghi "không xác định").
 */
export async function fetchStampLocation(driverId?: string | null): Promise<{ latitude: number; longitude: number } | null> {
  if (!driverId) return null;
  try {
    const response = await apiClient.get(`/api/v1/locations/drivers/${encodeURIComponent(driverId)}`, { timeout: 4000 });
    const data = response.data?.data;
    if (Number.isFinite(data?.latitude) && Number.isFinite(data?.longitude)) {
      return { latitude: data.latitude, longitude: data.longitude };
    }
  } catch {
    // Không chặn việc chụp ảnh; server sẽ tự thử lấy lại lúc đóng dấu.
  }
  return null;
}

/**
 * Ghi giờ chụp ngay lập tức (onChange lần 1), rồi bổ sung toạ độ khi
 * location-service trả về (onChange lần 2) — không bắt tài xế chờ mạng.
 */
export function recordCapture(driverId: string | null | undefined, onChange: (meta: CaptureMeta) => void): void {
  const capturedAt = new Date().toISOString();
  onChange({ capturedAt });
  void fetchStampLocation(driverId).then((location) => {
    if (location) onChange({ capturedAt, ...location });
  });
}
