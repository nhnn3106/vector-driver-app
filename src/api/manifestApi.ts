import type { RejectionReasonInput } from '../types/rejectionReason';
import { apiClient } from './client';
import { Manifest, ManifestAddonOffer, ManifestStop } from '../types';
import axios from 'axios';

type StopCompletionDetails = {
  notes?: string;
  evidenceImageUrl?: string;
  /** Bắt buộc khi status = FAILED ở điểm giao (xem DeliveryFailureReason). */
  failureReason?: string;
  /** Kiện KHÔNG tick khi hoàn tất (lấy thiếu / giao thiếu). */
  missingUnitIds?: string[];
  missingReason?: string;
};

const ARRIVAL_ERROR_MESSAGES: Record<string, string> = {
  OUTSIDE_ARRIVAL_GEOFENCE: 'Bạn chưa ở đủ gần điểm dừng.',
  DRIVER_LOCATION_UNAVAILABLE: 'Không lấy được vị trí hiện tại.',
  DRIVER_LOCATION_STALE: 'Vị trí GPS chưa được cập nhật, vui lòng chờ.',
  ARRIVAL_STOP_LOCATION_UNAVAILABLE:
    'Không xác định được tọa độ điểm dừng để xác nhận đã đến.',
  INVALID_STATUS_TRANSITION: 'Không thể thực hiện thao tác ở trạng thái hiện tại.',
};

function toDriverFacingStopStatusError(error: unknown): Error {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error : new Error('Không thể cập nhật trạng thái.');
  }

  const code = error.response?.data?.code;
  if (typeof code === 'string' && ARRIVAL_ERROR_MESSAGES[code]) {
    const mappedError = new Error(ARRIVAL_ERROR_MESSAGES[code]);
    Object.assign(mappedError, {
      code,
      details: error.response?.data?.details,
    });
    return mappedError;
  }

  const rawMsg = error.response?.data?.message;
  const isInvalidTransition =
    typeof rawMsg === 'string' &&
    (rawMsg.includes('Invalid stop status transition') || rawMsg.includes('cannot be changed'));
  const mappedError = new Error(
    isInvalidTransition
      ? 'Không thể thực hiện thao tác ở trạng thái hiện tại.'
      : rawMsg || 'Không thể cập nhật trạng thái. Vui lòng thử lại.',
  );
  Object.assign(mappedError, {
    httpStatus: error.response?.status,
    serverResponse: error.response?.data,
  });
  return mappedError;
}

export const manifestApi = {
  // Get all manifests
  getManifests: async (): Promise<Manifest[]> => {
    const res = await apiClient.get('/api/v1/manifests');
    return res.data?.data || res.data || [];
  },

  // Get manifest by ID
  getManifestById: async (id: string): Promise<Manifest> => {
    const res = await apiClient.get(`/api/v1/manifests/${id}`);
    return res.data?.data || res.data;
  },

  // Get manifests assigned to driver
  getDriverManifests: async (driverId: string): Promise<Manifest[]> => {
    const all = await manifestApi.getManifests();
    return all.filter((m) => m.driverId === driverId || !m.driverId);
  },

  // Operational lifecycle: IN_PROGRESS -> ARRIVED -> COMPLETED.
    updateStopStatus: async (
      stopId: string,
      status: 'IN_PROGRESS' | 'ARRIVED' | 'COMPLETED' | 'FAILED',
      details?: StopCompletionDetails,
      idempotencyKey?: string,
    ) => {
      try {
        const res = await apiClient.patch(`/api/v1/manifests/stops/${stopId}/status`, { status, ...details }, {
          headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        });
      return res.data;
    } catch (error) {
      throw toDriverFacingStopStatusError(error);
    }
  },

  // Accept manifest
  acceptManifest: async (id: string): Promise<Manifest> => {
    const res = await apiClient.post(`/api/v1/manifests/${id}/accept`);
    return res.data?.data || res.data;
  },

  // Reject manifest
  rejectManifest: async (id: string, reason?: RejectionReasonInput): Promise<Manifest> => {
    const res = await apiClient.post(`/api/v1/manifests/${id}/reject`, reason);
    return res.data?.data || res.data;
  },

  getPendingAddonOffers: async (driverId: string): Promise<ManifestAddonOffer[]> => {
    const res = await apiClient.get(`/api/v1/drivers/${driverId}/addon-offers`, {
      params: { status: 'PENDING' },
    });
    return res.data?.data || res.data || [];
  },

  acceptAddonOffer: async (id: string, driverId: string): Promise<Manifest> => {
    const res = await apiClient.post(`/api/v1/addon-offers/${id}/accept`, { driverId });
    return res.data?.data || res.data;
  },

  rejectAddonOffer: async (id: string, driverId: string): Promise<ManifestAddonOffer> => {
    const res = await apiClient.post(`/api/v1/addon-offers/${id}/reject`, { driverId });
    return res.data?.data || res.data;
  },
};
