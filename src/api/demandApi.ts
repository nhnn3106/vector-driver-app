import { apiClient } from './client';
import { DemandHeatmap } from '../types';

export const demandApi = {
  // Heatmap cầu/cung quanh vị trí tài xế (số liệu gộp theo ô lưới).
  getHeatmap: async (lat: number, lng: number, radiusKm = 30): Promise<DemandHeatmap> => {
    const res = await apiClient.get('/api/v1/dispatch/demand-heatmap', {
      params: { lat, lng, radiusKm },
    });
    return res.data?.data || res.data;
  },
};
