import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { IncidentReportRequest } from '../types';
import axios from 'axios';

export const incidentApi = {
  reportIncident: async (request: IncidentReportRequest) => {
    try {
      const res = await apiClient.post('/api/v1/incidents', request);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.FLEET_URL}/api/v1/incidents`, request);
      return res.data?.data || res.data;
    }
  },
};
