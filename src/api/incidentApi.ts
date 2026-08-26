import { apiClient } from './client';
import { IncidentReportRequest } from '../types';

export const incidentApi = {
  reportIncident: async (request: IncidentReportRequest) => {
    const res = await apiClient.post('/api/v1/incidents', request);
    return res.data?.data || res.data;
  },
};
