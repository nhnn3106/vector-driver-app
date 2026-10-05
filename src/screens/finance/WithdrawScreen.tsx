import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverColors, DriverRadii } from '../../constants/driver-theme';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { BankAccount, WithdrawalRequest } from '../../types';
import { parseServerDate } from '../../utils/serverDate';

const MIN_AMOUNT = 50000;
const FEE = 5500;

const STATUS_LABEL: Record<string, { text: string; color: string; bg: string }> = {
  PENDING: { text: 'Chờ duyệt', color: '#B45309', bg: '#FEF3C7' },
  APPROVED: { text: 'Đã chuyển', color: '#047857', bg: '#D1FAE5' },
  REJECTED: { text: 'Bị từ chối', color: '#B91C1C', bg: '#FEE2E2' },
};

function formatVnd(value: number): string {
  return value.toLocaleString('vi-VN');
}

export function WithdrawScreen() {
  const navigation = useNavigation<any>();
  const fee = FEE;
  const driver = useAuthStore((state) => state.driver);
  const {
    wallet,
    bankAccounts,
    withdrawals,
    isLoading,
    fetchWallet,
    fetchBankAccounts,
    fetchWithdrawals,
    requestWithdrawal,
  } = useWalletStore();

  const walletUserId = driver?.id;
  const [rawAmount, setRawAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [isPickingAccount, setIsPickingAccount] = useState(false);

  useEffect(() => {
    if (!walletUserId) return;
    fetchWallet(walletUserId, true);
    fetchWithdrawals(walletUserId);
  }, [walletUserId]);

  // Tải lại mỗi lần quay về màn này: tài xế hay bấm "Thêm tài khoản" sang màn
  // Ngân hàng rồi quay lại, tải một lần lúc mount thì không thấy tài khoản mới.
  useFocusEffect(
    useCallback(() => {
      if (walletUserId) fetchBankAccounts(walletUserId);
    }, [walletUserId]),
  );

  const available = wallet?.balance ?? 0;
  // Mặc định là tài khoản mặc định; tài xế có thể chọn tài khoản khác cho riêng lệnh này.
  const selectedAccount = useMemo(
    () =>
      bankAccounts.find((account) => account.id === selectedAccountId) ??
      bankAccounts.find((account) => account.isDefault) ??
      bankAccounts[0],
    [bankAccounts, selectedAccountId],
  );
  const pending = withdrawals.find((item) => item.status === 'PENDING');

  const amount = Number(rawAmount.replace(/\D/g, '')) || 0;
  const netAmount = Math.max(0, amount - fee);

  // Chặn ngay trên máy để tài xế biết lý do trước khi bấm, nhưng luật thật vẫn
  // do server quyết định — đây chỉ là lớp giải thích.
  const blockReason = (() => {
    if (!selectedAccount) return 'Bạn chưa thêm tài khoản ngân hàng nhận tiền.';
    if (pending) return `Lệnh ${pending.requestCode} đang chờ duyệt. Vui lòng đợi xử lý xong.`;
    if (amount > 0 && amount < MIN_AMOUNT) return `Số tiền rút tối thiểu là ${formatVnd(MIN_AMOUNT)} đ.`;
    if (amount > available) return 'Số dư khả dụng không đủ.';
    return null;
  })();

  const canSubmit = amount >= MIN_AMOUNT && !blockReason && !isSubmitting;

  const handleAmountChange = (text: string) => {
    const digits = text.replace(/\D/g, '');
    setRawAmount(digits ? formatVnd(Number(digits)) : '');
  };

  const handleWithdrawAll = () => {
    if (available <= 0) return;
    setRawAmount(formatVnd(Math.floor(available)));
  };

  const handleSubmit = async () => {
    if (!walletUserId || !canSubmit) return;
    setIsSubmitting(true);
    try {
      const request = await requestWithdrawal(walletUserId, {
        amount,
        bankAccountId: selectedAccount?.id,
      });
      setRawAmount('');
      Alert.alert(
        'Đã gửi lệnh rút',
        `Lệnh ${request.requestCode} đang chờ duyệt.\nSố thực nhận: ${formatVnd(request.netAmount)} đ.`,
      );
    } catch (error: any) {
      Alert.alert('Không rút được', error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rút tiền về ngân hàng</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.bankCard}>
            <Text style={styles.bankCardLabel}>Tài khoản nhận</Text>
            {selectedAccount ? (
              <>
                <TouchableOpacity
                  style={styles.bankCardInner}
                  onPress={() => setIsPickingAccount((open) => !open)}
                >
                  <BankAccountInfo account={selectedAccount} />
                  <Text style={styles.changeAccountText}>{isPickingAccount ? 'Đóng' : 'Đổi'}</Text>
                </TouchableOpacity>

                {isPickingAccount && (
                  <View style={styles.accountList}>
                    {bankAccounts.map((account) => {
                      const isSelected = account.id === selectedAccount.id;
                      return (
                        <TouchableOpacity
                          key={account.id}
                          style={[styles.accountOption, isSelected && styles.accountOptionSelected]}
                          onPress={() => {
                            setSelectedAccountId(account.id);
                            setIsPickingAccount(false);
                          }}
                        >
                          <BankAccountInfo account={account} />
                          {isSelected && (
                            <Ionicons name="checkmark-circle" size={20} color={DriverColors.primary} />
                          )}
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity
                      style={styles.addAccountBtn}
                      onPress={() => {
                        setIsPickingAccount(false);
                        navigation.navigate('BankAccounts');
                      }}
                    >
                      <Ionicons name="add-circle-outline" size={18} color={DriverColors.primary} />
                      <Text style={styles.addAccountText}>Thêm tài khoản khác</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            ) : (
              <TouchableOpacity
                style={styles.addAccountBtn}
                onPress={() => navigation.navigate('BankAccounts')}
              >
                <Ionicons name="add-circle-outline" size={18} color={DriverColors.primary} />
                <Text style={styles.addAccountText}>Thêm tài khoản ngân hàng</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.amountLabel}>Số tiền muốn rút</Text>
          <View style={styles.inputContainer}>
            <Text style={styles.currencySymbol}>đ</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0"
              keyboardType="number-pad"
              value={rawAmount}
              onChangeText={handleAmountChange}
              placeholderTextColor={DriverColors.muted}
            />
          </View>

          <View style={styles.balanceRow}>
            <Text style={styles.balanceText}>
              Khả dụng:{' '}
              <Text style={styles.balanceHighlight}>
                {isLoading && !wallet ? '…' : `${formatVnd(available)} đ`}
              </Text>
            </Text>
            <TouchableOpacity style={styles.withdrawAllBtn} onPress={handleWithdrawAll}>
              <Text style={styles.withdrawAllText}>Rút toàn bộ</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.feeCard}>
            <View style={styles.feeRow}>
              <Text style={styles.feeLabel}>Phí giao dịch</Text>
              <Text style={styles.feeValue}>{fee ? `${formatVnd(fee)} đ` : 'Miễn phí'}</Text>
            </View>
            <View style={[styles.feeRow, styles.feeRowLast]}>
              <Text style={styles.feeLabelStrong}>Thực nhận</Text>
              <Text style={styles.feeValueStrong}>{formatVnd(netAmount)} đ</Text>
            </View>
          </View>

          {blockReason && (
            <View style={styles.noticeBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
              <Text style={styles.noticeText}>{blockReason}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Gửi lệnh rút</Text>
            )}
          </TouchableOpacity>

          {withdrawals.length > 0 && (
            <View style={styles.historySection}>
              <Text style={styles.historyTitle}>Lệnh gần đây</Text>
              {withdrawals.slice(0, 5).map((item) => (
                <WithdrawalRow key={item.id} item={item} />
              ))}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function BankAccountInfo({ account }: { account: BankAccount }) {
  return (
    <View style={styles.bankInfo}>
      <View style={styles.bankLogo}>
        <Text style={styles.bankLogoText}>{account.bankCode}</Text>
      </View>
      <View style={styles.flexShrink}>
        <Text style={styles.bankName} numberOfLines={1}>
          {account.bankName}
        </Text>
        <Text style={styles.bankNumber}>
          {account.accountNumber} · {account.accountHolder}
        </Text>
      </View>
    </View>
  );
}

function WithdrawalRow({ item }: { item: WithdrawalRequest }) {
  const status = STATUS_LABEL[item.status] ?? STATUS_LABEL.PENDING;
  return (
    <View style={styles.historyRow}>
      <View style={styles.flexShrink}>
        <Text style={styles.historyCode}>{item.requestCode}</Text>
        <Text style={styles.historyMeta}>
          {item.bankName} · {parseServerDate(item.requestedAt).toLocaleDateString('vi-VN')}
        </Text>
        {item.status === 'REJECTED' && !!item.rejectReason && (
          <Text style={styles.historyReason}>{item.rejectReason}</Text>
        )}
      </View>
      <View style={styles.historyRight}>
        <Text style={styles.historyAmount}>{formatVnd(item.netAmount)} đ</Text>
        <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
          <Text style={[styles.statusText, { color: status.color }]}>{status.text}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DriverColors.surface },
  flex: { flex: 1 },
  flexShrink: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: DriverColors.heading },
  headerSpacer: { width: 40 },
  content: { padding: 20, paddingBottom: 40 },
  bankCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.medium,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
  },
  bankCardLabel: { fontSize: 12, color: DriverColors.muted, marginBottom: 10, fontWeight: '600' },
  bankCardInner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bankInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  bankLogo: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankLogoText: { fontSize: 12, fontWeight: '800', color: DriverColors.primary },
  bankName: { fontSize: 14, fontWeight: '700', color: DriverColors.heading },
  bankNumber: { fontSize: 12, color: DriverColors.muted, marginTop: 2 },
  changeAccountText: { fontSize: 13, fontWeight: '700', color: DriverColors.primary, marginLeft: 12 },
  accountList: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: DriverColors.border,
    gap: 8,
  },
  accountOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: DriverRadii.small,
    borderWidth: 1,
    borderColor: DriverColors.border,
  },
  accountOptionSelected: { borderColor: DriverColors.primary, backgroundColor: '#EFF6FF' },
  addAccountBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  addAccountText: { fontSize: 14, fontWeight: '600', color: DriverColors.primary },
  amountLabel: { fontSize: 13, fontWeight: '600', color: DriverColors.heading, marginTop: 24, marginBottom: 8 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.medium,
    borderWidth: 1,
    borderColor: DriverColors.border,
    paddingHorizontal: 16,
  },
  currencySymbol: { fontSize: 22, fontWeight: '700', color: DriverColors.muted, marginRight: 8 },
  amountInput: { flex: 1, fontSize: 26, fontWeight: '800', color: DriverColors.heading, paddingVertical: 14 },
  balanceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  balanceText: { fontSize: 13, color: DriverColors.muted },
  balanceHighlight: { fontWeight: '700', color: DriverColors.heading },
  withdrawAllBtn: { paddingVertical: 4, paddingHorizontal: 10 },
  withdrawAllText: { fontSize: 13, fontWeight: '700', color: DriverColors.primary },
  feeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.medium,
    borderWidth: 1,
    borderColor: DriverColors.border,
    paddingHorizontal: 16,
    marginTop: 20,
  },
  feeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  feeRowLast: { borderBottomWidth: 0 },
  feeLabel: { fontSize: 13, color: DriverColors.muted },
  feeValue: { fontSize: 13, color: DriverColors.heading, fontWeight: '600' },
  feeLabelStrong: { fontSize: 14, fontWeight: '700', color: DriverColors.heading },
  feeValueStrong: { fontSize: 16, fontWeight: '800', color: DriverColors.primary },
  noticeBox: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderRadius: DriverRadii.small,
    padding: 12,
    marginTop: 16,
  },
  noticeText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 18 },
  submitBtn: {
    backgroundColor: DriverColors.primary,
    borderRadius: DriverRadii.medium,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  submitBtnDisabled: { backgroundColor: DriverColors.border },
  submitText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  historySection: { marginTop: 28 },
  historyTitle: { fontSize: 14, fontWeight: '700', color: DriverColors.heading, marginBottom: 10 },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.small,
    borderWidth: 1,
    borderColor: DriverColors.border,
    padding: 12,
    marginBottom: 8,
  },
  historyCode: { fontSize: 13, fontWeight: '700', color: DriverColors.heading },
  historyMeta: { fontSize: 11, color: DriverColors.muted, marginTop: 2 },
  historyReason: { fontSize: 11, color: '#B91C1C', marginTop: 4 },
  historyRight: { alignItems: 'flex-end', gap: 6 },
  historyAmount: { fontSize: 14, fontWeight: '800', color: DriverColors.heading },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  statusText: { fontSize: 10, fontWeight: '700' },
});
