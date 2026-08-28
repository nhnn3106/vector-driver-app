import { apiClient } from './client';
import { DriverStatus, Task } from '../types';

export const fleetApi = {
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
