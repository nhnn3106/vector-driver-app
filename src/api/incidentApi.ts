import { apiClient } from './client';
import { IncidentReportRequest } from '../types';

export const incidentApi = {
  reportIncident: async (request: IncidentReportRequest) => {
    const res = await apiClient.post('/api/v1/incidents', request);
    return res.data?.data || res.data;
  },

  /**
   * Sự cố còn mở gần nhất của tài xế (Tai nạn / Hỏng xe chưa xử lý xong) — để
   * mở hội thoại/gọi quản trị viên. null khi không có.
   */
  getMyOpenIncident: async (driverId: string): Promise<{ id: string; incidentType: string; createdAt: string } | null> => {
    const res = await apiClient.get(`/api/v1/incidents/by-driver/${driverId}`);
    const items: Array<{ id: string; incidentType: string; status: string; createdAt: string }> =
      res.data?.data || res.data || [];
    const open = items
      .filter((item) => item.status !== 'RESOLVED' && (item.incidentType === 'ACCIDENT' || item.incidentType === 'BREAKDOWN'))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return open[0] ?? null;
  },

  /** Driver taps "I'm OK" during the 30s accident-check window before it auto-confirms. */
  confirmSafe: async (incidentId: string, driverId: string) => {
    const res = await apiClient.post(`/api/v1/incidents/${incidentId}/confirm-safe`, null, {
      params: { driverId },
    });
    return res.data?.data || res.data;
  },
};
