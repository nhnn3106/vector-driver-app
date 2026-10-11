import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTaskStore } from '../../store/useTaskStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { DriverRatingReceived, Manifest, PaymentTransaction } from '../../types';
import { ScreenHeader } from '../../components/ScreenHeader';
import { parseServerDate } from '../../utils/serverDate';
import { StarRow } from '../../components/StarRow';
import { ratingApi } from '../../api/ratingApi';
import {
  CREDIT_TYPES,
  LedgerLineTone,
  STATUS_LABELS,
  TRANSACTION_LABELS,
  formatVnd,
  summarizeOrderLedger,
} from '../../utils/walletLedger';

/** Backend giới hạn 200 đơn mỗi lần tra đánh giá. */
const MAX_RATING_LOOKUP = 200;

const deliveredOrderIds = (manifest: Manifest): string[] => [...new Set(
  (manifest.stops || [])
    .filter((stop) => stop.stopType === 'DELIVERY' && ['COMPLETED', 'SUCCESS'].includes(stop.status as string))
    .map((stop) => stop.orderId),
)];

export const HistoryScreen = ({ navigation, route }: any) => {
  const initialTab = route?.params?.tab === 'transactions' ? 'wallet' : 'trips';
  const [activeTab, setActiveTab] = useState<'trips' | 'wallet'>(initialTab);

  const driver = useAuthStore((state) => state.driver);
  const { manifests, isLoading: isTaskLoading, fetchDriverManifests } = useTaskStore();
  const { transactions, fetchTransactions, isLoading: isWalletLoading } = useWalletStore();

  const userId = driver?.userId || driver?.id || '6';

  useEffect(() => {
    if (driver?.id) {
      fetchDriverManifests(driver.id);
    }
    if (userId) {
      fetchTransactions(userId);
    }
  }, [driver, userId]);

  // Đánh giá doanh nghiệp cho các đơn đã giao trong những chuyến đang hiển thị.
  const [ratingsByOrderId, setRatingsByOrderId] = useState<Record<string, DriverRatingReceived>>({});
  const ratedOrderIdsKey = useMemo(
    () => [...new Set(manifests.flatMap(deliveredOrderIds))].slice(0, MAX_RATING_LOOKUP).join('|'),
    [manifests],
  );
  useEffect(() => {
    if (!ratedOrderIdsKey) return;
    let isCurrent = true;
    ratingApi
      .getMyRatings(ratedOrderIdsKey.split('|'))
      .then((ratings) => {
        if (isCurrent) setRatingsByOrderId(Object.fromEntries(ratings.map((rating) => [rating.orderId, rating])));
      })
      .catch((error) => console.warn('[HistoryScreen] Could not load ratings:', error));
    return () => {
      isCurrent = false;
    };
  }, [ratedOrderIdsKey]);

  const handleRefresh = () => {
    if (activeTab === 'trips') {
      fetchDriverManifests(driver?.id);
    } else {
      fetchTransactions(userId);
    }
  };

  type WalletListItem =
    | { kind: 'single'; key: string; tx: PaymentTransaction }
    | { kind: 'order'; key: string; orderId: string; items: PaymentTransaction[] };

  // Mọi bút toán cùng đơn (giữ/hoàn/nộp ký quỹ, phí nền tảng, cước) gộp thành
  // 1 thẻ: từng dòng riêng lẻ là sổ kế toán, tài xế không tự suy ra được mình
  // được bao nhiêu và ví đổi bao nhiêu (xem utils/walletLedger).
  const walletListItems = useMemo<WalletListItem[]>(() => {
    const result: WalletListItem[] = [];
    const orderGroupIndex = new Map<string, number>();

    transactions.forEach((tx) => {
      if (tx.orderId) {
        const existingIndex = orderGroupIndex.get(tx.orderId);
        const existingGroup = existingIndex !== undefined ? result[existingIndex] : undefined;
        if (existingGroup?.kind === 'order') {
          existingGroup.items.push(tx);
          return;
        }
        orderGroupIndex.set(tx.orderId, result.length);
        result.push({ kind: 'order', key: `order-${tx.orderId}`, orderId: tx.orderId, items: [tx] });
        return;
      }
      result.push({ kind: 'single', key: String(tx.id), tx });
    });

    return result;
  }, [transactions]);

  const toneColor = (tone: LedgerLineTone) =>
    tone === 'credit' ? '#059669' : tone === 'debit' ? '#DC2626' : '#64748B';
  const tonePrefix = (tone: LedgerLineTone) => (tone === 'credit' ? '+' : tone === 'debit' ? '-' : '');

  const renderOrderReceipt = (group: Extract<WalletListItem, { kind: 'order' }>) => {
    const summary = summarizeOrderLedger(group.items);
    const title = summary.orderCode ? `Đơn ${summary.orderCode}` : 'Đơn hàng';

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeText}>
              {title}
              {summary.paymentLabel ? <Text style={styles.paymentTag}>  · {summary.paymentLabel}</Text> : null}
            </Text>
            <Text style={styles.dateText}>
              {summary.latestAt ? parseServerDate(summary.latestAt).toLocaleString('vi-VN') : 'Vừa xong'}
            </Text>
          </View>
          <View style={[styles.badge, summary.settled ? styles.badgeDone : styles.badgeProgress]}>
            <Text style={[styles.badgeText, summary.settled ? styles.badgeTextDone : styles.badgeTextProgress]}>
              {summary.settled ? 'Đã tất toán' : 'Đang giao'}
            </Text>
          </View>
        </View>

        {summary.earning !== null && (
          <View style={styles.earningBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.earningLabel}>Thu nhập của bạn</Text>
              {summary.earningInCash && (
                <Text style={styles.earningNote}>Đã nằm trong tiền mặt bạn thu</Text>
              )}
            </View>
            <Text style={styles.earningAmount}>+{formatVnd(summary.earning)}</Text>
          </View>
        )}

        {summary.cashCollected !== null && (
          <View style={styles.cashRow}>
            <Ionicons name="cash-outline" size={14} color="#475569" />
            <Text style={styles.cashText}>
              Tiền mặt đã thu từ khách: <Text style={styles.cashAmount}>{formatVnd(summary.cashCollected)}</Text>
            </Text>
          </View>
        )}

        <View style={styles.receiptBody}>
          {summary.lines.map((line) => (
            <View key={line.key} style={styles.receiptRow}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.receiptLabel}>{line.label}</Text>
                {line.note ? <Text style={styles.receiptNote}>{line.note}</Text> : null}
              </View>
              <Text style={[styles.receiptAmount, { color: toneColor(line.tone) }]}>
                {tonePrefix(line.tone)}{formatVnd(line.amount)}
              </Text>
            </View>
          ))}
          <View style={[styles.receiptRow, styles.receiptTotalRow]}>
            <Text style={[styles.receiptLabel, styles.receiptTotalLabel]}>Số dư ví thay đổi</Text>
            <Text
              style={[
                styles.receiptAmount,
                styles.receiptTotalAmount,
                { color: summary.walletDelta > 0 ? '#059669' : summary.walletDelta < 0 ? '#DC2626' : '#64748B' },
              ]}
            >
              {summary.walletDelta > 0 ? '+' : summary.walletDelta < 0 ? '-' : ''}
              {formatVnd(Math.abs(summary.walletDelta))}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderTransactionItem = ({ item }: { item: PaymentTransaction }) => {
    const isPositive = CREDIT_TYPES.has(item.transactionType);
    const isSuccess = item.status === 'SUCCESS';
    const label = TRANSACTION_LABELS[item.transactionType] || item.description || item.transactionType;
    const detail = item.description && item.description !== label ? item.description : null;
    // Mã ngân hàng (Sepay...) giúp đối chiếu sao kê; mã nội bộ #TX-id thì không.
    const bankRef = ['DEPOSIT', 'WITHDRAWAL'].includes(item.transactionType) ? item.referenceCode : null;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeText}>{label}</Text>
            <Text style={styles.dateText}>
              {item.createdAt ? parseServerDate(item.createdAt).toLocaleString('vi-VN') : 'Vừa xong'}
            </Text>
          </View>
          <View style={[styles.badge, isSuccess ? styles.badgeDone : styles.badgeProgress]}>
            <Text style={[styles.badgeText, isSuccess ? styles.badgeTextDone : styles.badgeTextProgress]}>
              {STATUS_LABELS[item.status] || item.status || 'Thành công'}
            </Text>
          </View>
        </View>

        <View style={styles.txRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            {detail ? <Text style={styles.receiptNote}>{detail}</Text> : null}
            {bankRef ? <Text style={styles.txRef}>Mã ngân hàng: {bankRef}</Text> : null}
          </View>
          <Text style={[styles.txAmount, { color: isPositive ? '#059669' : '#DC2626' }]}>
            {isPositive ? '+' : '-'}{formatVnd(item.amount)}
          </Text>
        </View>
      </View>
    );
  };

  const renderManifestItem = ({ item }: { item: Manifest }) => {
    const isDone = item.status === 'COMPLETED';
    const tripRatings = deliveredOrderIds(item)
      .map((orderId) => ratingsByOrderId[orderId])
      .filter(Boolean) as DriverRatingReceived[];
    const tripAverage = tripRatings.length
      ? tripRatings.reduce((sum, rating) => sum + rating.stars, 0) / tripRatings.length
      : null;
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => navigation.navigate('ManifestDetail', { manifestId: item.id })}
        style={styles.card}
      >
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.codeText}>{item.manifestCode}</Text>
            <Text style={styles.dateText}>
              {item.createdAt ? parseServerDate(item.createdAt).toLocaleDateString('vi-VN') : 'Hôm nay'}
            </Text>
          </View>
          <View style={[styles.badge, isDone ? styles.badgeDone : styles.badgeProgress]}>
            <Text style={[styles.badgeText, isDone ? styles.badgeTextDone : styles.badgeTextProgress]}>
              {item.status}
            </Text>
          </View>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Đơn hàng</Text>
            <Text style={styles.metricValue}>{item.totalOrders} đơn</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Quãng đường</Text>
            <Text style={styles.metricValue}>{item.totalDistanceKm?.toFixed(1) || 0} km</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricLabel}>Khối lượng</Text>
            <Text style={styles.metricValue}>{item.totalWeight?.toFixed(1) || 0} kg</Text>
          </View>
        </View>

        {tripAverage !== null && (
          <View style={styles.tripRatingRow}>
            <StarRow value={Math.round(tripAverage * 2) / 2} size={13} />
            <Text style={styles.tripRatingText}>
              {tripAverage.toFixed(1).replace('.', ',')} · {tripRatings.length} đánh giá từ doanh nghiệp
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const isLoading = activeTab === 'trips' ? isTaskLoading : isWalletLoading;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader title="Lịch Sử Hoạt Động" />

      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'trips' && styles.tabButtonActive]}
          onPress={() => setActiveTab('trips')}
        >
          <Ionicons
            name="map-outline"
            size={16}
            color={activeTab === 'trips' ? '#2563EB' : '#64748B'}
          />
          <Text
            style={[styles.tabText, activeTab === 'trips' && styles.tabTextActive]}
          >
            Chuyến Hàng
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'wallet' && styles.tabButtonActive]}
          onPress={() => setActiveTab('wallet')}
        >
          <Ionicons
            name="wallet-outline"
            size={16}
            color={activeTab === 'wallet' ? '#2563EB' : '#64748B'}
          />
          <Text
            style={[styles.tabText, activeTab === 'wallet' && styles.tabTextActive]}
          >
            Giao Dịch Ví
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'trips' ? (
        <FlatList
          data={manifests}
          keyExtractor={(item) => item.id}
          renderItem={renderManifestItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyText}>Chưa có lịch sử chuyến hàng nào.</Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={walletListItems}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) =>
            item.kind === 'order' ? renderOrderReceipt(item) : renderTransactionItem({ item: item.tx })
          }
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyText}>Chưa có giao dịch biến động số dư nào.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  tripRatingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 10,
    paddingTop: 8,
  },
  tripRatingText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  list: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  codeText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dateText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeDone: {
    backgroundColor: '#D1FAE5',
  },
  badgeProgress: {
    backgroundColor: '#DBEAFE',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  badgeTextDone: {
    color: '#065F46',
  },
  badgeTextProgress: {
    color: '#1E40AF',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
  },
  metric: {
    alignItems: 'center',
    flex: 1,
  },
  metricLabel: {
    fontSize: 10,
    color: '#94A3B8',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginTop: 2,
  },
  empty: {
    padding: 48,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#94A3B8',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 10,
    paddingTop: 10,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    gap: 6,
  },
  tabButtonActive: {
    backgroundColor: '#DBEAFE',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  tabTextActive: {
    color: '#2563EB',
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
  },
  txRef: {
    fontSize: 12,
    color: '#64748B',
    fontFamily: 'monospace',
  },
  txAmount: {
    fontSize: 16,
    fontWeight: '900',
  },
  receiptBody: {
    paddingTop: 4,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  receiptTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 4,
    paddingTop: 10,
  },
  receiptLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  receiptNote: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 1,
  },
  paymentTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  earningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  earningLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#065F46',
  },
  earningNote: {
    fontSize: 11,
    color: '#047857',
    marginTop: 1,
  },
  earningAmount: {
    fontSize: 18,
    fontWeight: '900',
    color: '#059669',
  },
  cashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  cashText: {
    fontSize: 12,
    color: '#475569',
  },
  cashAmount: {
    fontWeight: '800',
    color: '#0F172A',
  },
  receiptTotalLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  receiptAmount: {
    fontSize: 13,
    fontWeight: '700',
  },
  receiptTotalAmount: {
    fontSize: 16,
    fontWeight: '900',
  },
});
