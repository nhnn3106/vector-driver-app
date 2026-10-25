import { apiClient } from './client';
import type { RejectionReasonInput } from '../types/rejectionReason';

export const dispatchApi = {
  acceptManifest: async (manifestId: string) => {
    const response = await apiClient.post(`/api/v1/manifests/${manifestId}/accept`);
    return response.data;
  },
  // Không có lý do => POST không body như trước (backend ghi UNSPECIFIED).
  rejectManifest: async (manifestId: string, reason?: RejectionReasonInput) => {
    const response = await apiClient.post(`/api/v1/manifests/${manifestId}/reject`, reason);
    return response.data;
  },
};
