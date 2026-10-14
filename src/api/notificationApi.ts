import { apiClient } from './client';

export interface AppNotification {
  _id: string;
  userId: string;
  title: string;
  body: string;
  /** Nội dung đầy đủ nhiều dòng (vd. đổi bảng giá); không có thì dùng body. */
  detail?: string;
  type: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

interface NotificationListResult {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
}

export const notificationApi = {
  registerDeviceToken: async (expoPushToken: string, platform: string): Promise<void> => {
    await apiClient.post('/api/v1/notifications/device-tokens', { expoPushToken, platform });
  },

  unregisterDeviceToken: async (expoPushToken: string): Promise<void> => {
    await apiClient.delete('/api/v1/notifications/device-tokens', { data: { expoPushToken } });
  },

  getNotifications: async (page = 1, limit = 20): Promise<NotificationListResult> => {
    const res = await apiClient.get('/api/v1/notifications', { params: { page, limit } });
    return res.data?.data || res.data;
  },

  getNotification: async (id: string): Promise<AppNotification> => {
    const res = await apiClient.get(`/api/v1/notifications/${id}`);
    return res.data?.data || res.data;
  },

  getUnreadCount: async (): Promise<number> => {
    const res = await apiClient.get('/api/v1/notifications/unread-count');
    const data = res.data?.data || res.data;
    return data?.count ?? 0;
  },

  markAsRead: async (id: string): Promise<void> => {
    await apiClient.patch(`/api/v1/notifications/${id}/read`);
  },

  markAllAsRead: async (): Promise<void> => {
    await apiClient.patch('/api/v1/notifications/read-all');
  },
};
