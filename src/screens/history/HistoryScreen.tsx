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
import { StarRow } from '../../components/StarRow';
import { ratingApi } from '../../api/ratingApi';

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

  // Khớp đúng CREDIT_TYPES bên payment-service (PaymentTransactionNotifyListener)
  // — trước đây liệt kê tay 'TRIP_PAYOUT'/'MARGIN_LOAN', hai giá trị không hề
  // tồn tại trong TransactionType thật, nên nhiều khoản cộng tiền thật (hoàn
  // ký quỹ, thực nhận cước, nạp ký quỹ...) bị hiển thị nhầm thành trừ tiền (đỏ).
  const CREDIT_TYPES = new Set([
    'DEPOSIT',
    'COLLATERAL_DEPOSIT',
    'REFUND',
    'DRIVER_ESCROW_REFUND',
    'GROSS_EARNING',
    'NET_PAYOUT',
    'MARGIN_LOAN_DISBURSEMENT',
    'ADVANCE_T0_DISBURSEMENT',
    'SHIPPING_FEE_PAYOUT',
  ]);

  // Các bước cấn trừ dòng tiền của CashflowAllocationService (cước gộp → phí
  // nền tảng → nợ vay ký quỹ → thực nhận) chỉ NET_PAYOUT (và MARGIN_LOAN_REPAYMENT
  // khi ăn hết cước) mới thực sự đổi số dư ví — các dòng còn lại chỉ để đọc sổ.
  // Gộp chung 1 đơn thành 1 "biên lai" để tài xế không tưởng nhầm 3 dòng SUCCESS
  // là 3 lần cộng/trừ tiền độc lập rồi tự cộng dồn ra số sai.
  const WATERFALL_TYPES = new Set([
    'GROSS_EARNING',
    'PLATFORM_FEE_DEDUCTION',
    'MARGIN_LOAN_REPAYMENT',
    'NET_PAYOUT',
  ]);
  const WATERFALL_STEP_ORDER: Record<string, number> = {
    GROSS_EARNING: 0,
    PLATFORM_FEE_DEDUCTION: 1,
    MARGIN_LOAN_REPAYMENT: 2,
    NET_PAYOUT: 3,
  };

  type WalletListItem =
    | { kind: 'single'; key: string; tx: PaymentTransaction }
    | { kind: 'order'; key: string; orderId: string; items: PaymentTransaction[] };

  const walletListItems = useMemo<WalletListItem[]>(() => {
    const result: WalletListItem[] = [];
    const orderGroupIndex = new Map<string, number>();

    transactions.forEach((tx) => {
      if (WATERFALL_TYPES.has(tx.transactionType) && tx.orderId) {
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

  const renderOrderReceipt = (group: Extract<WalletListItem, { kind: 'order' }>) => {
    const items = [...group.items].sort(
      (a, b) => (WATERFALL_STEP_ORDER[a.transactionType] ?? 99) - (WATERFALL_STEP_ORDER[b.transactionType] ?? 99),
    );
    const totalItem = items[items.length - 1];
    const latest = items.reduce((a, b) => (new Date(a.createdAt) > new Date(b.createdAt) ? a : b));
    const allSuccess = items.every((tx) => tx.status === 'SUCCESS');

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeText}>Đơn {group.orderId}</Text>
            <Text style={styles.dateText}>
              {latest.createdAt ? new Date(latest.createdAt).toLocaleString('vi-VN') : 'Vừa xong'}
            </Text>
          </View>
          <View style={[styles.badge, allSuccess ? styles.badgeDone : styles.badgeProgress]}>
            <Text style={[styles.badgeText, allSuccess ? styles.badgeTextDone : styles.badgeTextProgress]}>
              {allSuccess ? 'SUCCESS' : 'ĐANG XỬ LÝ'}
            </Text>
          </View>
        </View>

        <View style={styles.receiptBody}>
          {items.map((tx) => {
            const isTotal = tx.id === totalItem.id;
            const isPositive = CREDIT_TYPES.has(tx.transactionType);
            return (
              <View key={tx.id} style={[styles.receiptRow, isTotal && styles.receiptTotalRow]}>
                <Text
                  style={[styles.receiptLabel, isTotal && styles.receiptTotalLabel]}
                  numberOfLines={1}
                >
                  {tx.description || tx.transactionType}
                </Text>
                <Text
                  style={[
                    styles.receiptAmount,
                    isTotal && styles.receiptTotalAmount,
                    { color: isPositive ? '#059669' : '#DC2626' },
                  ]}
                >
                  {isPositive ? '+' : '-'}{tx.amount.toLocaleString('vi-VN')} đ
                </Text>
              </View>
            );
          })}
          <Text style={styles.receiptRef}>Mã GD: {totalItem.referenceCode || `#TX-${totalItem.id}`}</Text>
        </View>
      </View>
    );
  };

  const renderTransactionItem = ({ item }: { item: PaymentTransaction }) => {
    const isPositive = CREDIT_TYPES.has(item.transactionType);

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.codeText}>{item.description || item.transactionType}</Text>
            <Text style={styles.dateText}>
              {item.createdAt ? new Date(item.createdAt).toLocaleString('vi-VN') : 'Vừa xong'}
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              item.status === 'SUCCESS'
                ? styles.badgeDone
                : styles.badgeProgress,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                item.status === 'SUCCESS' ? styles.badgeTextDone : styles.badgeTextProgress,
              ]}
            >
              {item.status || 'THÀNH CÔNG'}
            </Text>
          </View>
        </View>

        <View style={styles.txRow}>
          <Text style={styles.txRef}>Mã GD: {item.referenceCode || `#TX-${item.id}`}</Text>
          <Text
            style={[
              styles.txAmount,
              isPositive
                ? { color: '#059669' }
                : { color: '#DC2626' },
            ]}
          >
            {isPositive ? '+' : '-'}{item.amount.toLocaleString('vi-VN')} đ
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
              {item.createdAt ? new Date(item.createdAt).toLocaleDateString('vi-VN') : 'Hôm nay'}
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
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    marginRight: 8,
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
  receiptRef: {
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: 'monospace',
    marginTop: 6,
  },
});
