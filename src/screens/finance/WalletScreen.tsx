import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii, DriverShadow } from '../../constants/driver-theme';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';

export function WalletScreen() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const { wallet, isLoading, fetchWallet } = useWalletStore();

  const userId = driver?.userId || driver?.id;

  useEffect(() => {
    if (!userId) return;
    fetchWallet(userId);
    // usePushNotifications đã làm mới ví ngay khi có push biến động số dư;
    // poll ở đây chỉ là lưới an toàn (app không nhận được push, offline lúc
    // đó...) để màn hình không đứng yên khi số dư đổi ở nơi khác.
    const intervalId = setInterval(() => fetchWallet(userId, true), 20_000);
    return () => clearInterval(intervalId);
  }, [userId]);

  const handleRefresh = () => {
    if (userId) {
      fetchWallet(userId);
    }
  };

  const balance = wallet?.balance ?? 0;
  const depositBalance = wallet?.depositBalance ?? 0;
  const isDepositInsufficient = depositBalance <= 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
    <ScreenHeader title="Ví & Thanh Toán" />
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
    >
      
      {/* Wallet Balance Card */}
      <View style={styles.balanceCard}>
        <View style={styles.balanceHeader}>
          <Text style={styles.balanceLabel}>Số dư khả dụng</Text>
          <TouchableOpacity onPress={() => navigation.navigate('History')} style={styles.historyBtn}>
            <Ionicons name="time-outline" size={16} color="#FFF" />
            <Text style={styles.historyText}>Lịch sử</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.balanceAmount}>{balance.toLocaleString('vi-VN')} đ</Text>

        <View style={styles.actionRow}>
          <TouchableOpacity 
            style={[styles.actionBtn, styles.withdrawBtn]} 
            onPress={() => navigation.navigate('Withdraw')}
          >
            <Ionicons name="arrow-up" size={18} color={DriverColors.primary} />
            <Text style={styles.withdrawBtnText}>Rút tiền</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.depositBtn]}
            onPress={() => navigation.navigate('WalletDeposit')}
          >
            <Ionicons name="arrow-down" size={18} color="#FFF" />
            <Text style={styles.depositBtnText}>Nạp tiền</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Services */}
      <Text style={styles.sectionTitle}>Dịch vụ thanh toán</Text>
      <View style={styles.serviceRow}>
        <TouchableOpacity style={styles.serviceItem} onPress={() => navigation.navigate('Advance')}>
          <View style={[styles.serviceIconWrap, { backgroundColor: '#FFF5F0' }]}>
            <Ionicons name="flash" size={24} color="#FF7E40" />
          </View>
          <Text style={styles.serviceLabel}>Ứng tiền cước</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.serviceItem} onPress={() => navigation.navigate('History')}>
          <View style={[styles.serviceIconWrap, { backgroundColor: '#F0F6FF' }]}>
            <Ionicons name="receipt-outline" size={24} color={DriverColors.primary} />
          </View>
          <Text style={styles.serviceLabel}>Lịch sử giao dịch</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.serviceItem} onPress={() => navigation.navigate('BankAccounts')}>
          <View style={[styles.serviceIconWrap, { backgroundColor: '#F0FFF4' }]}>
            <Ionicons name="card-outline" size={24} color={DriverColors.success} />
          </View>
          <Text style={styles.serviceLabel}>Ngân hàng</Text>
        </TouchableOpacity>
      </View>

      {/* Collateral / Ký quỹ */}
      <Text style={styles.sectionTitle}>Ký quỹ nhận đơn</Text>
      <View style={[styles.codCard, styles.collateralCard, isDepositInsufficient && styles.codCardLocked]}>
        <View style={styles.codHeader}>
          <View>
            <Text style={styles.codLabel}>Số dư ký quỹ</Text>
            <Text style={[styles.codAmount, isDepositInsufficient && styles.codAmountLocked]}>
              {depositBalance.toLocaleString('vi-VN')} đ
            </Text>
          </View>
          {isDepositInsufficient && (
            <View style={styles.lockedBadge}>
              <Ionicons name="warning" size={14} color="#DC2626" />
              <Text style={styles.lockedBadgeText}>CHƯA KÝ QUỸ</Text>
            </View>
          )}
        </View>

        {isDepositInsufficient && (
          <Text style={styles.lockedWarningText}>
            Chưa ký quỹ. Tài khoản sẽ không được giao đơn mới cho đến khi nạp ký quỹ.
          </Text>
        )}

        <TouchableOpacity
          style={[styles.codBtn, isDepositInsufficient ? styles.codBtnLocked : styles.codBtnNormal]}
          onPress={() => navigation.navigate('CollateralDeposit')}
        >
          <Ionicons name="qr-code-outline" size={20} color="#FFF" />
          <Text style={styles.codBtnText}>{isDepositInsufficient ? 'Ký quỹ ngay' : 'Xem chi tiết ký quỹ'}</Text>
        </TouchableOpacity>
      </View>

    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DriverColors.background,
  },
  container: {
    flex: 1,
    backgroundColor: DriverColors.surface,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  balanceCard: {
    backgroundColor: DriverColors.primary,
    borderRadius: DriverRadii.large,
    padding: 20,
    marginBottom: 24,
    ...DriverShadow,
  },
  balanceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  balanceLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
  },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: DriverRadii.pill,
    gap: 4,
  },
  historyText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  balanceAmount: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 24,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: DriverRadii.medium,
    gap: 8,
  },
  withdrawBtn: {
    backgroundColor: '#FFF',
  },
  withdrawBtnText: {
    color: DriverColors.primary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  depositBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  depositBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: DriverColors.heading,
    marginBottom: 12,
  },
  serviceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  serviceItem: {
    alignItems: 'center',
    width: '30%',
  },
  serviceIconWrap: {
    width: 60,
    height: 60,
    borderRadius: DriverRadii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  serviceLabel: {
    fontSize: 12,
    color: DriverColors.body,
    fontWeight: '600',
    textAlign: 'center',
  },
  codCard: {
    backgroundColor: '#FFF',
    borderRadius: DriverRadii.large,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
    ...DriverShadow,
  },
  collateralCard: {
    marginBottom: 24,
  },
  codCardLocked: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  codHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  codLabel: {
    fontSize: 13,
    color: DriverColors.body,
    fontWeight: '600',
  },
  codAmount: {
    fontSize: 24,
    fontWeight: '800',
    color: DriverColors.heading,
    marginTop: 2,
  },
  codAmountLocked: {
    color: '#DC2626',
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  lockedBadgeText: {
    color: '#DC2626',
    fontSize: 10,
    fontWeight: 'bold',
  },
  lockedWarningText: {
    fontSize: 11,
    color: '#EF4444',
    marginTop: 8,
    fontWeight: '500',
  },
  codBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: DriverRadii.medium,
    gap: 8,
  },
  codBtnNormal: {
    backgroundColor: DriverColors.heading,
  },
  codBtnLocked: {
    backgroundColor: '#EF4444',
  },
  codBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
