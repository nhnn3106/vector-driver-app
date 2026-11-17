import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii, DriverShadow } from '../../constants/driver-theme';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { Reveal } from '@/components/motion/Reveal';
import { CountUpText } from '@/components/motion/CountUpText';
import { formatVnd } from '../../utils/money';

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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
    <ScreenHeader title="Ví" />
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={handleRefresh} />}
    >
      
      {/* Wallet Balance Card */}
      <Reveal style={styles.balanceCard}>
        <View style={styles.balanceHeader}>
          <Text style={styles.balanceLabel}>Số dư khả dụng</Text>
          <PressableScale onPress={() => navigation.navigate('History')} style={styles.historyBtn}>
            <Ionicons name="time-outline" size={16} color="#FFF" />
            <Text style={styles.historyText}>Lịch sử</Text>
          </PressableScale>
        </View>
        <CountUpText value={balance} format={formatVnd} style={styles.balanceAmount} />

        <View style={styles.actionRow}>
          <PressableScale 
            style={[styles.actionBtn, styles.withdrawBtn]} 
            onPress={() => navigation.navigate('Withdraw')}
          >
            <Ionicons name="arrow-up" size={18} color={DriverColors.primary} />
            <Text style={styles.withdrawBtnText}>Rút tiền</Text>
          </PressableScale>
          <PressableScale
            style={[styles.actionBtn, styles.depositBtn]}
            onPress={() => navigation.navigate('WalletDeposit')}
          >
            <Ionicons name="arrow-down" size={18} color="#FFF" />
            <Text style={styles.depositBtnText}>Nạp tiền</Text>
          </PressableScale>
        </View>
      </Reveal>

      {/* Services */}
      <Reveal index={1} style={styles.serviceList}>
        <PressableScale style={styles.serviceRow} scaleTo={0.98} onPress={() => navigation.navigate('History')}>
          <Ionicons name="receipt-outline" size={20} color={DriverColors.body} />
          <Text style={styles.serviceLabel}>Lịch sử giao dịch</Text>
          <Ionicons name="chevron-forward" size={18} color={DriverColors.muted} />
        </PressableScale>
        <View style={styles.serviceDivider} />
        <PressableScale style={styles.serviceRow} scaleTo={0.98} onPress={() => navigation.navigate('BankAccounts')}>
          <Ionicons name="card-outline" size={20} color={DriverColors.body} />
          <Text style={styles.serviceLabel}>Tài khoản ngân hàng</Text>
          <Ionicons name="chevron-forward" size={18} color={DriverColors.muted} />
        </PressableScale>
      </Reveal>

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
  // Danh sách thao tác: một khối, các dòng chia bằng đường kẻ (không phải ô icon tô nền).
  serviceList: {
    backgroundColor: DriverColors.background,
    borderRadius: DriverRadii.medium,
    borderWidth: 1,
    borderColor: DriverColors.border,
    overflow: 'hidden',
  },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  serviceDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 48,
    backgroundColor: DriverColors.border,
  },
  serviceLabel: {
    flex: 1,
    fontSize: 15,
    color: DriverColors.heading,
    fontWeight: '600',
  },
});
