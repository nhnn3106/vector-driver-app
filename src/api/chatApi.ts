import { apiClient } from './client';

export interface ChatMessage {
  _id: string;
  /** Hội thoại theo đơn (với doanh nghiệp) — có đúng một trong orderId / incidentId. */
  orderId?: string;
  /** Hội thoại theo sự cố (với quản trị viên). */
  incidentId?: string;
  /** Id người dùng IAM của người gửi (không phải fleet driverId). */
  senderId: string;
  senderRole: string;
  content: string;
  /** CALL = dòng nhật ký cuộc gọi thoại, người gửi là người gọi. */
  kind?: 'TEXT' | 'CALL';
  call?: { status: 'COMPLETED' | 'MISSED' | 'REJECTED'; durationSec?: number };
  readBy: string[];
  createdAt: string;
}

interface ChatMessageListResult {
  items: ChatMessage[];
  page: number;
  limit: number;
  total: number;
  /** Chỉ hội thoại sự cố: sự cố đã xử lý xong, không nhắn thêm được. */
  closed?: boolean;
}

export const chatApi = {
  getMessages: async (orderId: string, page = 1, limit = 100): Promise<ChatMessageListResult> => {
    const res = await apiClient.get(`/api/v1/chat/orders/${encodeURIComponent(orderId)}/messages`, {
      params: { page, limit },
    });
    return res.data?.data || res.data;
  },

  markRead: async (orderId: string): Promise<void> => {
    await apiClient.patch(`/api/v1/chat/orders/${encodeURIComponent(orderId)}/read`);
  },

  getIncidentMessages: async (incidentId: string, page = 1, limit = 100): Promise<ChatMessageListResult> => {
    const res = await apiClient.get(`/api/v1/chat/incidents/${encodeURIComponent(incidentId)}/messages`, {
      params: { page, limit },
    });
    return res.data?.data || res.data;
  },

  markIncidentRead: async (incidentId: string): Promise<void> => {
    await apiClient.patch(`/api/v1/chat/incidents/${encodeURIComponent(incidentId)}/read`);
  },
};
