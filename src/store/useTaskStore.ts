import { create } from 'zustand';
import { api } from '../lib/api';

export interface Task {
  id: number;
  orderId: number;
  driverId: number;
  status: string; // e.g. PENDING, IN_TRANSIT, DELIVERED
  manifestId?: number;
}

interface TaskState {
  tasks: Task[];
  activeTask: Task | null;
  driverStatus: string; // ONLINE, OFFLINE
  isLoading: boolean;
  fetchTasks: () => Promise<void>;
  updateTaskStatus: (taskId: number, status: string) => Promise<void>;
  toggleDriverStatus: (driverId: number, status: string) => Promise<void>;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  activeTask: null,
  driverStatus: 'OFFLINE',
  isLoading: false,

  fetchTasks: async () => {
    set({ isLoading: true });
    try {
      // API Gateway routes /api/v1/tasks to Fleet service
      const res = await api.get('/api/v1/tasks');
      const tasks: Task[] = res.data;
      
      const active = tasks.find(t => t.status === 'IN_TRANSIT' || t.status === 'PENDING') || null;
      set({ tasks, activeTask: active, isLoading: false });
    } catch (error) {
      console.log('Fetch tasks failed:', error);
      set({ isLoading: false });
    }
  },

  updateTaskStatus: async (taskId, status) => {
    set({ isLoading: true });
    try {
      await api.patch(`/api/v1/tasks/${taskId}/status`, { status });
      await get().fetchTasks(); // Refresh tasks
    } catch (error) {
      console.log('Update task status failed:', error);
      set({ isLoading: false });
    }
  },

  toggleDriverStatus: async (driverId, status) => {
    set({ isLoading: true });
    try {
      await api.patch(`/api/v1/drivers/${driverId}/status`, { status });
      set({ driverStatus: status, isLoading: false });
    } catch (error) {
      console.log('Toggle driver status failed:', error);
      set({ isLoading: false });
    }
  },
}));
