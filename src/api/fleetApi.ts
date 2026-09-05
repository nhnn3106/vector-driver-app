import { apiClient } from './client';
import { Driver, DriverStatus, Task } from '../types';

export const fleetApi = {
  // Fetch the driver's current record — the source of truth for status.
  // Used on app cold-start instead of trusting the cached profile snapshot,
  // which goes stale the moment the driver toggles status without a fresh login.
  getDriverById: async (driverId: string): Promise<Driver> => {
    const res = await apiClient.get(`/api/v1/drivers/${driverId}`);
    return res.data?.data || res.data;
  },

  // Update driver availability status (AVAILABLE / BUSY / OFFLINE)
  updateDriverStatus: async (driverId: string, status: DriverStatus) => {
    const res = await apiClient.patch(`/api/v1/drivers/${driverId}/status`, { status });
    return res.data?.data || res.data;
  },

  // Get driver tasks
  getDriverTasks: async (driverId: string): Promise<Task[]> => {
    const res = await apiClient.get(`/api/v1/tasks/by-driver/${driverId}`);
    return res.data?.data || res.data || [];
  },

  // Update task status (EN_ROUTE, ARRIVED, COMPLETED, FAILED)
  updateTaskStatus: async (taskId: string, status: string) => {
    const res = await apiClient.patch(`/api/v1/tasks/${taskId}/status`, { status });
    return res.data?.data || res.data;
  },

  // Get vehicle by ID
  getVehicleById: async (id: string, accessToken?: string) => {
    const res = await apiClient.get(`/api/v1/vehicles/${id}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });
    return res.data?.data || res.data;
  },
};
