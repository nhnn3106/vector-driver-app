import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useState } from 'react';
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
import { Manifest, PaymentTransaction } from '../../types';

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
    'COD_COLLECTED',
  ]);

  const renderTransactionItem = ({ item }: { item: PaymentTransaction }) => {
    const isPositive = CREDIT_TYPES.has(item.transactionType);
    const isCod = item.transactionType === 'COD_COLLECTED';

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
              isCod
                ? { color: '#2563EB' }
                : isPositive
                ? { color: '#059669' }
                : { color: '#DC2626' },
            ]}
          >
            {isPositive ? '+' : isCod ? '+' : '-'}{item.amount.toLocaleString('vi-VN')} đ
          </Text>
        </View>
      </View>
    );
  };

  const renderManifestItem = ({ item }: { item: Manifest }) => {
    const isDone = item.status === 'COMPLETED';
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
      </TouchableOpacity>
    );
  };

  const isLoading = activeTab === 'trips' ? isTaskLoading : isWalletLoading;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Lịch Sử Hoạt Động</Text>
      </View>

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
          data={transactions}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderTransactionItem}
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
});
