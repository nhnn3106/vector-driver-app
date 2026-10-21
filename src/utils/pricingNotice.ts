/** Mục trên màn "Bảng giá cước": bảng giá, phí nền tảng theo hạng. */
export type PricingSection = 'pricing' | 'tiers';

type NoticeLike = { type?: string; data?: Record<string, unknown> | null } | null | undefined;

/** Thông báo đổi bảng giá hoặc đổi ưu đãi & phí theo hạng (data.kind = PRICING_CHANGE). */
export function isPricingNotice(notification: NoticeLike): boolean {
  return notification?.type === 'PRICING_CHANGE' || notification?.data?.kind === 'PRICING_CHANGE';
}

/** Mục cần mở cho thông báo đổi giá; null nếu không phải thông báo đổi giá. */
export function pricingSectionOf(notification: NoticeLike): PricingSection | null {
  if (!isPricingNotice(notification)) return null;
  return notification?.data?.scope === 'FEE_POLICY' ? 'tiers' : 'pricing';
}

/** Chữ trên nút đi tới màn bảng giá. */
export function pricingButtonLabel(section: PricingSection): string {
  return section === 'tiers' ? 'Xem phí nền tảng theo hạng' : 'Xem bảng giá cước';
}
