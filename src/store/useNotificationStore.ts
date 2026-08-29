import { create } from 'zustand';
import { AppNotification, notificationApi } from '../api/notificationApi';

interface NotificationState {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;

  fetchNotifications: () => Promise<void>;
  fetchUnreadCount: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  error: null,

  fetchNotifications: async () => {
    set({ isLoading: true, error: null });
    try {
      const result = await notificationApi.getNotifications();
      set({ notifications: result.items });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi tải danh sách thông báo' });
    } finally {
      set({ isLoading: false });
    }
  },

  fetchUnreadCount: async () => {
    try {
      const count = await notificationApi.getUnreadCount();
      set({ unreadCount: count });
    } catch (e) {
      console.warn('Không thể tải số thông báo chưa đọc:', e);
    }
  },

  markAsRead: async (id: string) => {
    const previous = get().notifications;
    set({
      notifications: previous.map((n) => (n._id === id ? { ...n, read: true } : n)),
      unreadCount: Math.max(0, get().unreadCount - (previous.find((n) => n._id === id)?.read ? 0 : 1)),
    });
    try {
      await notificationApi.markAsRead(id);
    } catch (e) {
      console.warn('Không thể đánh dấu đã đọc:', e);
    }
  },

  markAllAsRead: async () => {
    set({
      notifications: get().notifications.map((n) => ({ ...n, read: true })),
      unreadCount: 0,
    });
    try {
      await notificationApi.markAllAsRead();
    } catch (e) {
      console.warn('Không thể đánh dấu tất cả đã đọc:', e);
    }
  },
}));
