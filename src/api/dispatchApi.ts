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
};
