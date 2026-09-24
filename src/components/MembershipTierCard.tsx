import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverTierInfo, MembershipTier } from '../types';
import { StarRow } from './StarRow';

export const TIER_COLORS: Record<MembershipTier, { bg: string; text: string; border: string }> = {
  DONG: { bg: '#FFF7ED', text: '#9A3412', border: '#FED7AA' },
  BAC: { bg: '#F1F5F9', text: '#334155', border: '#CBD5E1' },
  VANG: { bg: '#FFFBEB', text: '#92400E', border: '#FCD34D' },
  KIM_CUONG: { bg: '#F0F9FF', text: '#075985', border: '#7DD3FC' },
};

const percent = (rate: number) => `${Math.round((Number(rate) || 0) * 100)}%`;
const decimal = (value: number) => (Number(value) || 0).toFixed(2).replace('.', ',');

/** Huy hiệu hạng nhỏ — đặt cạnh tên tài xế. */
export const TierBadge = ({ tier }: { tier: DriverTierInfo }) => {
  const colors = TIER_COLORS[tier.tier];
  return (
    <View style={[styles.badge, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <Ionicons name="ribbon" size={12} color={colors.text} />
      <Text style={[styles.badgeText, { color: colors.text }]}>HẠNG {tier.tierLabel.toUpperCase()}</Text>
    </View>
  );
};

/**
 * Hạng thành viên: sao trung bình và các tỉ lệ của lần xét gần nhất (xét lại
 * mỗi tuần), phí nền tảng đang áp dụng, và điều kiện lên hạng kế tiếp.
 */
export const MembershipTierCard = ({
  tier,
  loading,
  error,
}: {
  tier: DriverTierInfo | null;
  loading: boolean;
  error: string | null;
}) => {
  if (loading && !tier) {
    return (
      <View style={[styles.card, styles.center]}>
        <ActivityIndicator color="#2563EB" />
      </View>
    );
  }
  if (!tier) {
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>{error || 'Chưa tải được hạng thành viên.'}</Text>
      </View>
    );
  }

  const next = tier.nextTier;
  return (
    <View style={styles.card}>
      <View style={styles.ratingRow}>
        <View>
          <Text style={styles.bigNumber}>{decimal(tier.avgRating)}</Text>
          <StarRow value={Number(tier.avgRating)} size={16} />
          <Text style={styles.caption}>{tier.ratingCount} đánh giá gần nhất</Text>
        </View>
        <View style={styles.feeBox}>
          <Text style={styles.feeLabel}>Phí nền tảng</Text>
          <Text style={styles.feeValue}>{percent(tier.platformFeeRate)}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={styles.statLabel}>Giao thành công</Text>
          <Text style={styles.statValue}>{percent(tier.successRate)}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statLabel}>Đúng hạn</Text>
          <Text style={styles.statValue}>{percent(tier.onTimeRate)}</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statLabel}>Đơn {tier.windowDays} ngày</Text>
          <Text style={styles.statValue}>{tier.deliveryCount}</Text>
        </View>
      </View>

      {next ? (
        <View style={styles.nextBox}>
          <Text style={styles.nextTitle}>
            Lên hạng {next.tierLabel} (phí {percent(next.platformFeeRate)}) khi đạt:
          </Text>
          <Text style={styles.nextLine}>
            • Sao TB ≥ {decimal(next.minAvgRating)} · Thành công ≥ {percent(next.minSuccessRate)} · Đúng hạn ≥ {percent(next.minOnTimeRate)}
          </Text>
          <Text style={styles.nextLine}>• Ít nhất {next.minDeliveries} đơn giao thành công trong {tier.windowDays} ngày</Text>
        </View>
      ) : (
        <Text style={[styles.muted, { marginTop: 12 }]}>Bạn đang ở hạng cao nhất.</Text>
      )}

      <Text style={[styles.caption, { marginTop: 10 }]}>
        {tier.evaluatedAt
          ? `Xét lại mỗi tuần · lần gần nhất ${new Date(tier.evaluatedAt).toLocaleDateString('vi-VN')}`
          : 'Xét lại mỗi tuần · tài xế mới bắt đầu ở hạng Đồng, 5 sao'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  center: { alignItems: 'center', justifyContent: 'center', minHeight: 80 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 8,
  },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  ratingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  bigNumber: { fontSize: 28, fontWeight: '800', color: '#0F172A', marginBottom: 2 },
  caption: { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  feeBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'flex-end',
  },
  feeLabel: { fontSize: 10, color: '#64748B', fontWeight: '700' },
  feeValue: { fontSize: 20, fontWeight: '800', color: '#2563EB' },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 14,
    paddingTop: 12,
  },
  stat: { flex: 1 },
  statLabel: { fontSize: 10, color: '#94A3B8' },
  statValue: { fontSize: 14, fontWeight: '800', color: '#334155', marginTop: 2 },
  nextBox: {
    marginTop: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  nextTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  nextLine: { fontSize: 11.5, color: '#475569', lineHeight: 17 },
  muted: { fontSize: 12.5, color: '#64748B' },
});
