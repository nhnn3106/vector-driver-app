import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { Manifest, ManifestAddonOffer, ManifestStop } from '../types';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

type StopCompletionDetails = {
  notes?: string;
  evidenceImageUrl?: string;
};

const dispatcherHeaders = async () => {
  const token = await AsyncStorage.getItem('driver_token');
  return token ? { Authorization: `Bearer ${token}` } : undefined;
};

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

  // Operational lifecycle: IN_PROGRESS -> ARRIVED -> SUCCESS.
  // COMPLETED remains available only for manifests created by older app versions.
  updateStopStatus: async (
    stopId: string,
    status: 'IN_PROGRESS' | 'ARRIVED' | 'SUCCESS' | 'COMPLETED' | 'FAILED',
    details?: StopCompletionDetails
  ) => {
    try {
      const res = await apiClient.patch(`/api/v1/manifests/stops/${stopId}/status`, { status, ...details });
      return res.data;
    } catch (e) {
      const res = await axios.patch(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/stops/${stopId}/status`, { status, ...details }, { headers: await dispatcherHeaders() });
      return res.data;
    }
  },

  // Accept manifest
  acceptManifest: async (id: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/manifests/${id}/accept`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/${id}/accept`, undefined, { headers: await dispatcherHeaders() });
      return res.data?.data || res.data;
    }
  },

  // Reject manifest
  rejectManifest: async (id: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/manifests/${id}/reject`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/manifests/${id}/reject`, undefined, { headers: await dispatcherHeaders() });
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
        headers: await dispatcherHeaders(),
      });
      return res.data?.data || res.data || [];
    }
  },

  acceptAddonOffer: async (id: string, driverId: string): Promise<Manifest> => {
    try {
      const res = await apiClient.post(`/api/v1/addon-offers/${id}/accept`, { driverId });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/addon-offers/${id}/accept`, { driverId }, { headers: await dispatcherHeaders() });
      return res.data?.data || res.data;
    }
  },

  rejectAddonOffer: async (id: string, driverId: string): Promise<ManifestAddonOffer> => {
    try {
      const res = await apiClient.post(`/api/v1/addon-offers/${id}/reject`, { driverId });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.post(`${API_CONFIG.DISPATCHER_URL}/api/v1/addon-offers/${id}/reject`, { driverId }, { headers: await dispatcherHeaders() });
      return res.data?.data || res.data;
    }
  },
};
