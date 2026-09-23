import { apiClient } from './client';
import { DriverRatingReceived, DriverTierInfo } from '../types';

/**
 * Hạng thành viên và đánh giá doanh nghiệp dành cho tài xế đang đăng nhập —
 * order-service tự đổi JWT sang hồ sơ fleet, nên không cần truyền driverId.
 */
export const ratingApi = {
  getMyTier: async (): Promise<DriverTierInfo> => {
    const res = await apiClient.get('/api/v1/tiers/drivers/me');
    return res.data?.data || res.data;
  },

  /** Đánh giá nhận được; truyền orderIds để lấy đúng các đơn đang xem, bỏ trống để lấy gần nhất. */
  getMyRatings: async (orderIds: string[] = []): Promise<DriverRatingReceived[]> => {
    const params = new URLSearchParams();
    orderIds.forEach((id) => params.append('orderIds', id));
    const query = params.toString();
    const res = await apiClient.get(`/api/v1/ratings/drivers/me${query ? `?${query}` : ''}`);
    return res.data?.data || res.data || [];
  },
};
