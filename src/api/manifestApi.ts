import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { Manifest, ManifestAddonOffer, ManifestStop } from '../types';
import axios from 'axios';

export const manifestApi = {
  // Get all manifests
  getManifests: async (): Promise<Manifest[]> => {
    try {
      const res = await apiClient.get('/api/v1/manifests');
      return res.data?.data || res.data || [];
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests`);
      return res.data?.data || res.data || [];
    }
  },

  // Get manifest by ID
  getManifestById: async (id: string): Promise<Manifest> => {
    try {
      const res = await apiClient.get(`/api/v1/manifests/${id}`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/${id}`);
      return res.data?.data || res.data;
    }
  },

  // Get manifests assigned to driver
  getDriverManifests: async (driverId: string): Promise<Manifest[]> => {
    const all = await manifestApi.getManifests();
    return all.filter((m) => m.driverId === driverId || !m.driverId);
  },

  // Update stop status (e.g. IN_PROGRESS, COMPLETED, FAILED)
  updateStopStatus: async (
    stopId: string,
    status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED',
    notes?: string
  ) => {
    try {
      const res = await apiClient.patch(`/api/v1/manifests/stops/${stopId}/status`, { status, notes });
      return res.data;
    } catch (e) {
      return { success: true, status };
    }
  },

  // Accept manifest
  acceptManifest: async (id: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/manifests/${id}/accept`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/${id}/accept`);
      return res.data?.data || res.data;
    }
  },

  // Reject manifest
  rejectManifest: async (id: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/manifests/${id}/reject`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/${id}/reject`);
      return res.data?.data || res.data;
    }
  },

  getPendingAddonOffers: async (driverId: string): Promise<ManifestAddonOffer[]> => {
    try {
      const res = await apiClient.get(`/api/v1/drivers/${driverId}/addon-offers`, {
        params: { status: 'PENDING' },
      });
      return res.data?.data || res.data || [];
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.DISPATCHER_URL}/api/v1/drivers/${driverId}/addon-offers`, {
        params: { status: 'PENDING' },
      });
      return res.data?.data || res.data || [];
    }
  },

  acceptAddonOffer: async (id: string, driverId: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/addon-offers/${id}/accept`, { driverId });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/addon-offers/${id}/accept`, { driverId });
      return res.data?.data || res.data;
    }
  },

  rejectAddonOffer: async (id: string, driverId: string): Promise<ManifestAddonOffer> => {
    try {
      const res = await apiClient.post(`/api/v1/addon-offers/${id}/reject`, { driverId });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/addon-offers/${id}/reject`, { driverId });
      return res.data?.data || res.data;
    }
  },
};
