import { apiClient } from './client';

export interface ChatMessage {
  _id: string;
  orderId: string;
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
};
