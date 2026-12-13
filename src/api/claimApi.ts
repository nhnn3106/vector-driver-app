import { apiClient } from './client';

/** Hồ sơ khiếu nại thiếu/mất kiện liên quan tới tài xế đang đăng nhập (order-service). */
export type DriverClaimStatus =
  | 'AWAITING_BUSINESS'
  | 'OPEN'
  | 'UNDER_REVIEW'
  | 'NEED_INFO'
  | 'APPROVED'
  | 'APPROVED_PLATFORM'
  | 'REJECTED'
  | 'DISMISSED';

export interface DriverClaimUnit {
  shipmentUnitId: string;
  unitCode: string;
  itemName: string | null;
  declaredValue: number | null;
  fareShare: number | null;
  escrowStillHeld: boolean;
}

export interface DriverClaimEvent {
  actorType: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
}

export interface DriverClaim {
  id: string;
  claimCode: string;
  orderCode: string | null;
  source: 'DRIVER_DECLARED' | 'BUSINESS' | 'RECIPIENT' | 'PICKUP_DISPUTE';
  status: DriverClaimStatus;
  liability: string | null;
  description: string | null;
  requestedAmount: number | null;
  approvedAmount: number | null;
  fareRefundAmount: number | null;
  driverSanction: string | null;
  sanctionStatus: 'NONE' | 'PENDING' | 'APPLIED' | null;
  decisionNote: string | null;
  dueAt: string | null;
  createdAt: string;
  units: DriverClaimUnit[];
  events: DriverClaimEvent[];
  driverExplanation: string | null;
  driverExplainedAt: string | null;
}

const unwrap = <T>(res: any): T => res.data?.data ?? res.data;

export const claimApi = {
  list: async (): Promise<DriverClaim[]> => unwrap<DriverClaim[]>(await apiClient.get('/api/v1/orders/claims/driver')) || [],

  get: async (claimId: string): Promise<DriverClaim> =>
    unwrap<DriverClaim>(await apiClient.get(`/api/v1/orders/claims/driver/${encodeURIComponent(claimId)}`)),

  explain: async (claimId: string, note: string): Promise<DriverClaim> =>
    unwrap<DriverClaim>(
      await apiClient.post(`/api/v1/orders/claims/driver/${encodeURIComponent(claimId)}/explanation`, { note }),
    ),
};

/** Hồ sơ còn nhận giải trình (khớp ParcelClaimService.explainByDriver). */
export const canExplain = (claim: DriverClaim) =>
  claim.status === 'OPEN' || claim.status === 'UNDER_REVIEW' || claim.status === 'NEED_INFO';

export const CLAIM_STATUS_LABEL: Record<DriverClaimStatus, string> = {
  AWAITING_BUSINESS: 'Chờ doanh nghiệp xác nhận',
  OPEN: 'Đang mở',
  UNDER_REVIEW: 'Đang xét',
  NEED_INFO: 'Cần bổ sung',
  APPROVED: 'Lỗi tài xế',
  APPROVED_PLATFORM: 'Nền tảng chịu',
  REJECTED: 'Không chấp nhận',
  DISMISSED: 'Đã bỏ qua',
};

export const CLAIM_SOURCE_LABEL: Record<DriverClaim['source'], string> = {
  DRIVER_DECLARED: 'Bạn báo giao thiếu',
  BUSINESS: 'Doanh nghiệp báo thiếu',
  RECIPIENT: 'Người nhận báo thiếu',
  PICKUP_DISPUTE: 'Doanh nghiệp phản đối lấy thiếu',
};

export const SANCTION_LABEL: Record<string, string> = {
  NONE: 'Không xử lý',
  WARNING: 'Cảnh cáo',
  SUSPEND_7D: 'Khoá 7 ngày',
  SUSPEND_30D: 'Khoá 30 ngày',
  BAN: 'Khoá vĩnh viễn',
};

/** Màu nhãn trạng thái: chờ = vàng, lỗi tài xế = đỏ, đóng không phạt = xanh lá. */
export const claimTone = (status: DriverClaimStatus) => {
  if (status === 'APPROVED') return { bg: '#FEE2E2', fg: '#B91C1C' };
  if (status === 'NEED_INFO') return { bg: '#FEF3C7', fg: '#B45309' };
  if (status === 'APPROVED_PLATFORM' || status === 'REJECTED' || status === 'DISMISSED') {
    return { bg: '#DCFCE7', fg: '#15803D' };
  }
  return { bg: '#DBEAFE', fg: '#1D4ED8' };
};
