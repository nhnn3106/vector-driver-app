import { apiClient } from './client';
import { IncidentReportRequest } from '../types';

export const incidentApi = {
  reportIncident: async (request: IncidentReportRequest) => {
    const res = await apiClient.post('/api/v1/incidents', request);
    return res.data?.data || res.data;
  },

  /** Driver taps "I'm OK" during the 30s accident-check window before it auto-confirms. */
  confirmSafe: async (incidentId: string, driverId: string) => {
    const res = await apiClient.post(`/api/v1/incidents/${incidentId}/confirm-safe`, null, {
      params: { driverId },
    });
    return res.data?.data || res.data;
  },
};
