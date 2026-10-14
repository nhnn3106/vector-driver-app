import { apiClient } from './client';

export type PeakWindow = { startHour: number; endHour: number };
export type PricingTable = {
  baseFare: number;
  ratePerKm: number;
  expressMultiplier: number;
  peakHourMultiplier: number;
  peakWindows: PeakWindow[];
  demandTiers: { minDemandRatio: number; surcharge: number }[];
  maxSurgeMultiplier: number;
  rainTiers: { minMmPerHour: number; surcharge: number }[];
};

export interface PublicPricing {
  current: PricingTable;
  upcoming: {
    effectiveAt: string;
    reason: string | null;
    changes: { field: keyof PricingTable; label: string; before: unknown; after: unknown }[];
    after: PricingTable;
    announcedAt: string;
  } | null;
  samples: { label: string; current: number; upcoming: number | null }[];
  noticeDays: number;
}

export type Tier = 'DONG' | 'BAC' | 'VANG' | 'KIM_CUONG';
export type FeePolicy = {
  enterpriseDiscountRates: Record<Tier, number>;
  driverPlatformFeeRates: Record<Tier, number>;
  returnFeeRate: number;
};
export interface FeePolicyView {
  current: FeePolicy;
  upcoming: { effectiveAt: string; reason: string | null; after: FeePolicy } | null;
  noticeDays: number;
}

/** Bảng giá cước đang áp dụng + thay đổi sắp áp dụng (ai-routing-service, mọi người đã đăng nhập). */
export const pricingApi = {
  getPublicPricing: async (): Promise<PublicPricing> => {
    const res = await apiClient.get('/api/v1/pricing/public');
    return res.data?.data || res.data;
  },

  /** Phí nền tảng theo hạng + phí hoàn (order-service), kèm thay đổi sắp áp dụng. */
  getFeePolicy: async (): Promise<FeePolicyView> => {
    const res = await apiClient.get('/api/v1/tiers/fee-policy');
    return res.data?.data || res.data;
  },
};
