import { apiClient } from './client';
import { API_CONFIG } from '../constants/config';
import { DriverStatus, Task } from '../types';
import axios from 'axios';

export const fleetApi = {
  // Update driver availability status (AVAILABLE / BUSY / OFFLINE)
  updateDriverStatus: async (driverId: string, status: DriverStatus) => {
    try {
      const res = await apiClient.patch(`/api/v1/drivers/${driverId}/status`, { status });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.patch(`${API_CONFIG.FLEET_URL}/api/v1/drivers/${driverId}/status`, { status });
      return res.data?.data || res.data;
    }
  },

  // Get driver tasks
  getDriverTasks: async (driverId: string): Promise<Task[]> => {
    try {
      const res = await apiClient.get(`/api/v1/tasks/by-driver/${driverId}`);
      return res.data?.data || res.data || [];
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.FLEET_URL}/api/v1/tasks/by-driver/${driverId}`);
      return res.data?.data || res.data || [];
    }
  },

  // Update task status (EN_ROUTE, ARRIVED, SUCCESS, FAILED)
  updateTaskStatus: async (taskId: string, status: string) => {
    try {
      const res = await apiClient.patch(`/api/v1/tasks/${taskId}/status`, { status });
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.patch(`${API_CONFIG.FLEET_URL}/api/v1/tasks/${taskId}/status`, { status });
      return res.data?.data || res.data;
    }
  },

  // Get vehicle by ID
  getVehicleById: async (id: string) => {
    try {
      const res = await apiClient.get(`/api/v1/vehicles/${id}`);
      return res.data?.data || res.data;
    } catch (e) {
      const res = await axios.get(`${API_CONFIG.FLEET_URL}/api/v1/vehicles/${id}`);
      return res.data?.data || res.data;
    }
  },
};
