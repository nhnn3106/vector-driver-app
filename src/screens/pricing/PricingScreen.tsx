import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { FeePolicyView, PricingTable, PublicPricing, Tier, pricingApi } from '../../api/pricingApi';
import { formatVnd } from '../../utils/money';
import { ratingApi } from '../../api/ratingApi';
import { PricingSection } from '../../utils/pricingNotice';

/*
 * Bảng giá cước cho tài xế: giá đang áp dụng, thay đổi sắp tới (báo trước ít
 * nhất 30 ngày) và thu nhập ước tính sau phí nền tảng theo hạng của tài xế.
 */

const ROWS: { field: keyof PricingTable; label: string }[] = [
  { field: 'baseFare', label: 'Cước mở cửa' },
  { field: 'ratePerKm', label: 'Đơn giá mỗi km' },
  { field: 'expressMultiplier', label: 'Hệ số EXPRESS' },
  { field: 'peakHourMultiplier', label: 'Hệ số giờ cao điểm' },
  { field: 'peakWindows', label: 'Khung giờ cao điểm' },
  { field: 'rainTiers', label: 'Phụ phí mưa' },
  { field: 'demandTiers', label: 'Phụ phí cung – cầu' },
  { field: 'maxSurgeMultiplier', label: 'Trần hệ số phụ phí' },
];

const TIERS: { key: Tier; label: string }[] = [
  { key: 'DONG', label: 'Đồng' },
  { key: 'BAC', label: 'Bạc' },
  { key: 'VANG', label: 'Vàng' },
  { key: 'KIM_CUONG', label: 'Kim cương' },
];

const vnd = formatVnd;
const decimal = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const percent = (rate: number) => `${decimal(rate * 100)}%`;
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
/** Tài xế nhận cước gốc trừ phí nền tảng theo hạng. */
const income = (fare: number, feeRate: number) => fare - Math.round(fare * feeRate);

function formatValue(field: keyof PricingTable, value: unknown): string {
  if (value === null || value === undefined) return '—';
  switch (field) {
    case 'baseFare':
      return vnd(Number(value));
    case 'ratePerKm':
      return `${vnd(Number(value))}/km`;
    case 'expressMultiplier':
    case 'peakHourMultiplier':
    case 'maxSurgeMultiplier':
      return `×${decimal(Number(value))}`;
    case 'peakWindows': {
      const windows = value as PricingTable['peakWindows'];
      return windows.length ? windows.map((w) => `${w.startHour}:00–${w.endHour}:59`).join(', ') : 'Không có';
    }
    case 'rainTiers': {
      const tiers = value as PricingTable['rainTiers'];
      return tiers.length ? tiers.map((t) => `≥${decimal(t.minMmPerHour)} mm/h: +${percent(t.surcharge)}`).join('\n') : 'Không áp dụng';
    }
    case 'demandTiers': {
      const tiers = value as PricingTable['demandTiers'];
      return tiers.length ? tiers.map((t) => `cầu/cung ≥${decimal(t.minDemandRatio)}: +${percent(t.surcharge)}`).join('\n') : 'Không áp dụng';
    }
    default:
      return String(value);
  }
}

export const PricingScreen = ({ navigation, route }: any) => {
  // Mở từ thông báo đổi giá: cuộn tới mục đó và tô sáng vài giây.
  const section: PricingSection | undefined = route?.params?.section;
  const scrollRef = useRef<ScrollView>(null);
  const sectionY = useRef<Partial<Record<PricingSection, number>>>({});
  const scrolledTo = useRef<PricingSection | null>(null);
  const [highlighted, setHighlighted] = useState<PricingSection | null>(null);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const [pricing, setPricing] = useState<PublicPricing | null>(null);
  const [feeRate, setFeeRate] = useState<number | null>(null);
  const [tierLabel, setTierLabel] = useState<string | null>(null);
  const [myTier, setMyTier] = useState<Tier | null>(null);
  const [fees, setFees] = useState<FeePolicyView | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setPricing(await pricingApi.getPublicPricing());
    } catch {
      setError('Không tải được bảng giá cước.');
    }
    try {
      setFees(await pricingApi.getFeePolicy());
    } catch {
      // Không có thì ẩn phần phí theo hạng.
    }
    try {
      const tier = await ratingApi.getMyTier();
      setFeeRate(Number(tier.platformFeeRate));
      setTierLabel(tier.tierLabel ?? null);
      setMyTier(tier.tier as Tier);
    } catch {
      // Chưa xét hạng: chỉ hiện cước.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = new Set(pricing?.upcoming?.changes.map((change) => change.field) ?? []);

  /** Vị trí từng mục (onLayout). Các mục còn xê dịch tới khi tải xong cả 3 API. */
  const onSectionLayout = (key: PricingSection, y: number) => {
    if (sectionY.current[key] === y) return;
    sectionY.current[key] = y;
    setLayoutVersion((version) => version + 1);
  };

  // Tải xong và mục được yêu cầu đã có vị trí: cuộn tới một lần rồi tô sáng.
  useEffect(() => {
    const y = section ? sectionY.current[section] : undefined;
    if (!section || isLoading || y === undefined || scrolledTo.current === section) return;
    scrolledTo.current = section;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    setHighlighted(section);
  }, [section, isLoading, layoutVersion]);

  useEffect(() => {
    if (!highlighted) return undefined;
    const timer = setTimeout(() => setHighlighted(null), 3000);
    return () => clearTimeout(timer);
  }, [highlighted]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Bảng giá cước</Text>
        <View style={{ width: 30 }} />
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={load} />}
      >
        {error && <Text style={styles.error}>{error}</Text>}

        <View
          onLayout={(event) => onSectionLayout('pricing', event.nativeEvent.layout.y)}
          style={[styles.section, highlighted === 'pricing' && styles.sectionHighlighted]}
        >
        {pricing?.upcoming && (
          <View style={styles.upcoming}>
            <Text style={styles.upcomingTitle}>Bảng giá mới áp dụng từ 00:00 ngày {day(pricing.upcoming.effectiveAt)}</Text>
            {!!pricing.upcoming.reason && <Text style={styles.upcomingText}>Lý do: {pricing.upcoming.reason}</Text>}
            <Text style={styles.upcomingNote}>Đơn đặt trước thời điểm này vẫn tính theo giá cũ.</Text>
          </View>
        )}

        {pricing && (
          <>
            <View style={styles.card}>
              {ROWS.map((row) => (
                <View key={row.field} style={[styles.row, changed.has(row.field) && styles.rowChanged]}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowValue}>{formatValue(row.field, pricing.current[row.field])}</Text>
                    {pricing.upcoming && changed.has(row.field) && (
                      <Text style={styles.rowNext}>
                        → {formatValue(row.field, pricing.upcoming.after[row.field])} (từ {day(pricing.upcoming.effectiveAt)})
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                {feeRate !== null
                  ? `Thu nhập ước tính${tierLabel ? ` (hạng ${tierLabel}` : ' ('}, phí nền tảng ${percent(feeRate)})`
                  : 'Cước mẫu'}
              </Text>
              {pricing.samples.map((sample) => (
                <View key={sample.label} style={styles.sample}>
                  <Text style={styles.sampleLabel}>{sample.label}</Text>
                  <Text style={styles.sampleValue}>
                    Cước {vnd(sample.current)}
                    {feeRate !== null ? ` · bạn nhận ≈ ${vnd(income(sample.current, feeRate))}` : ''}
                  </Text>
                  {sample.upcoming !== null && sample.upcoming !== sample.current && (
                    <Text style={styles.sampleNext}>
                      Từ {day(pricing.upcoming!.effectiveAt)}: cước {vnd(sample.upcoming)}
                      {feeRate !== null ? ` · bạn nhận ≈ ${vnd(income(sample.upcoming, feeRate))}` : ''}
                    </Text>
                  )}
                </View>
              ))}
              <Text style={styles.footnote}>
                Thu nhập thực tế còn tuỳ quãng đường, giờ cao điểm, thời tiết và hạng của bạn lúc giao.
              </Text>
            </View>
          </>
        )}

        </View>

        {fees && (
          <View
            onLayout={(event) => onSectionLayout('tiers', event.nativeEvent.layout.y)}
            style={[styles.card, highlighted === 'tiers' && styles.sectionHighlighted]}
          >
            <Text style={styles.sectionTitle}>Phí nền tảng theo hạng</Text>
            {fees.upcoming && (
              <Text style={styles.sampleNext}>
                Mức mới áp dụng cho đơn đặt từ 00:00 ngày {day(fees.upcoming.effectiveAt)}
                {fees.upcoming.reason ? ` — ${fees.upcoming.reason}` : ''}
              </Text>
            )}
            {TIERS.map(({ key, label }) => {
              const now = fees.current.driverPlatformFeeRates[key];
              const next = fees.upcoming?.after.driverPlatformFeeRates[key];
              return (
                <View key={key} style={[styles.row, myTier === key && styles.rowMine]}>
                  <Text style={styles.rowLabel}>
                    {label}
                    {myTier === key ? ' (bạn)' : ''}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowValue}>{percent(now)}</Text>
                    {next !== undefined && next !== now && (
                      <Text style={styles.rowNext}>→ {percent(next)} (từ {day(fees.upcoming!.effectiveAt)})</Text>
                    )}
                  </View>
                </View>
              );
            })}
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Phí hoàn hàng</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowValue}>{percent(fees.current.returnFeeRate)} cước (trả cho bạn)</Text>
                {fees.upcoming && fees.upcoming.after.returnFeeRate !== fees.current.returnFeeRate && (
                  <Text style={styles.rowNext}>
                    → {percent(fees.upcoming.after.returnFeeRate)} (từ {day(fees.upcoming.effectiveAt)})
                  </Text>
                )}
              </View>
            </View>
            <Text style={styles.footnote}>
              Mỗi đơn tính theo mức hiệu lực lúc đơn được đặt, kể cả khi bạn giao sau ngày đổi.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  content: { padding: 16, gap: 12 },
  error: { color: '#E11D48', fontSize: 13 },
  upcoming: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D', borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
  upcomingTitle: { fontSize: 14, fontWeight: '800', color: '#78350F' },
  upcomingText: { fontSize: 13, color: '#78350F' },
  upcomingNote: { fontSize: 11, color: '#92400E' },
  section: { gap: 12, margin: -4, padding: 2, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  sectionHighlighted: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 10 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  rowChanged: { backgroundColor: '#FFFBEB', borderRadius: 8, paddingHorizontal: 6 },
  rowMine: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 6 },
  rowLabel: { width: 120, fontSize: 13, fontWeight: '700', color: '#334155' },
  rowValue: { fontSize: 13, color: '#475569' },
  rowNext: { fontSize: 12, fontWeight: '800', color: '#B45309', marginTop: 2 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  sample: { gap: 2, paddingVertical: 4 },
  sampleLabel: { fontSize: 12, color: '#64748B' },
  sampleValue: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  sampleNext: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  footnote: { fontSize: 11, color: '#94A3B8' },
});
