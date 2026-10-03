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
    return response.data?.data || response.data;
  },
};
