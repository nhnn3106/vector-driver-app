import { apiClient } from './client';

export const dispatchApi = {
  acceptManifest: async (manifestId: string) => {
    const response = await apiClient.post(`/api/v1/manifests/${manifestId}/accept`);
    return response.data;
  },
  rejectManifest: async (manifestId: string) => {
    const response = await apiClient.post(`/api/v1/manifests/${manifestId}/reject`);
    return response.data;
  },
  requestArrivalException: async (stopId: string, reasonCode: string, reasonNote?: string) => {
    const response = await apiClient.post(`/api/v1/manifests/stops/${stopId}/arrival-exceptions`, { reasonCode, reasonNote });
    return response.data?.data || response.data;
  },
  getActiveArrivalException: async (stopId: string) => {
    const response = await apiClient.get(`/api/v1/manifests/stops/${stopId}/arrival-exceptions/active`);
    // Không có yêu cầu nào thì server trả { success: true, data: null } — phải ra null,
    // không được lấy cả object bọc ngoài (không có status) làm "yêu cầu đang mở".
    const body = response.data;
    return body && typeof body === 'object' && 'data' in body ? body.data ?? null : body ?? null;
  },
};
