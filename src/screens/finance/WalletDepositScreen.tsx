import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DriverColors, DriverRadii, DriverShadow } from '../../constants/driver-theme';
import { formatVnd, formatVndDigits } from '../../utils/money';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';
import { walletApi } from '../../api/walletApi';
import { useCountdown, formatCountdown } from '../../hooks/useCountdown';
import { WalletDepositQrDto } from '../../types';
import { SaveQrButton } from '../../components/SaveQrButton';

const MIN_AMOUNT = 10000;
const PRESETS = [100000, 200000, 500000, 1000000];
const POLL_MS = 4000;


/** Mã lỗi server (403, 5xx...) có message riêng; lỗi mạng thì báo chung. */
function serverMessage(error: any, fallback: string): string {
  return error?.response?.data?.message || error?.message || fallback;
}

async function depositTransactionIds(userId: string | number): Promise<Set<number>> {
  const list = await walletApi.getTransactionsByUserId(userId);
  return new Set(list.filter((tx) => tx.transactionType === 'DEPOSIT').map((tx) => tx.id));
}

export function WalletDepositScreen() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const { wallet, fetchWallet } = useWalletStore();

  // Cùng cách lấy id với WalletScreen — không có id
  // thật thì không gọi API, tránh hiện QR của ví người khác.
  const userId = driver?.userId || driver?.id;
  const balance = wallet?.balance ?? 0;

  const [rawAmount, setRawAmount] = useState('');
  const [qrData, setQrData] = useState<WalletDepositQrDto | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creditedAmount, setCreditedAmount] = useState<number | null>(null);
  const remainingMs = useCountdown(qrData?.expiresAt);

  // Giao dịch DEPOSIT đã có trước khi tạo mã. Không so createdAt với giờ máy:
  // server lưu LocalDateTime không kèm múi giờ nên so giờ dễ lệch. Giao dịch
  // DEPOSIT mới xuất hiện sau khi tạo mã chính là lần nạp này (ký quỹ ghi
  // COLLATERAL_DEPOSIT nên không lẫn vào).
  const knownDepositIds = useRef<Set<number> | null>(null);

  const amount = Number(rawAmount.replace(/\D/g, '')) || 0;
  const amountError = amount > 0 && amount < MIN_AMOUNT ? `Số tiền nạp tối thiểu là ${formatVnd(MIN_AMOUNT)}.` : null;
  const canCreate = amount >= MIN_AMOUNT && !isCreating && !!userId;

  useEffect(() => {
    if (userId) fetchWallet(userId, true);
  }, [userId]);

  // Chờ webhook Sepay ghi có trong lúc tài xế đang ở màn QR.
  useEffect(() => {
    if (!userId || !qrData || creditedAmount !== null) return;
    let cancelled = false;
    const intervalId = setInterval(async () => {
      if (!knownDepositIds.current) return;
      try {
        const list = await walletApi.getTransactionsByUserId(userId);
        const fresh = list.find(
          (tx) =>
            tx.transactionType === 'DEPOSIT' &&
            tx.status === 'SUCCESS' &&
            !knownDepositIds.current!.has(tx.id),
        );
        if (fresh && !cancelled) {
          setCreditedAmount(Number(fresh.amount) || 0);
          fetchWallet(userId, true);
        }
      } catch {
        // Mạng chập chờn: vòng poll sau thử lại.
      }
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, [userId, qrData, creditedAmount]);

  const handleAmountChange = (text: string) => {
    const digits = text.replace(/\D/g, '');
    setRawAmount(digits ? formatVndDigits(Number(digits)) : '');
  };

  const handleCreateQr = async () => {
    if (!userId || !canCreate) return;
    setIsCreating(true);
    setError(null);
    try {
      // Chụp mốc giao dịch TRƯỚC khi có mã, để không có khe nào mà tiền về rồi
      // lại bị tính là giao dịch cũ.
      knownDepositIds.current = await depositTransactionIds(userId);
      const data = await walletApi.getDepositQr(userId, amount);
      setQrData(data);
      setCreditedAmount(null);
    } catch (e: any) {
      knownDepositIds.current = null;
      setError(serverMessage(e, 'Không tạo được mã VietQR nạp tiền'));
    } finally {
      setIsCreating(false);
    }
  };

  // Mã ngắn chỉ dùng được một lần (webhook xoá mã khi khớp), nên nạp tiếp
  // hay đổi số tiền đều phải quay lại bước nhập để tạo mã mới.
  const resetToInput = () => {
    setQrData(null);
    setCreditedAmount(null);
    setError(null);
    knownDepositIds.current = null;
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </PressableScale>
        <Text style={styles.headerTitle}>Nạp tiền vào ví</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Số dư khả dụng</Text>
            <Text style={styles.balanceAmount}>{formatVnd(balance)}</Text>
          </View>

          {creditedAmount !== null ? (
            <View style={styles.successCard}>
              <Ionicons name="checkmark-circle" size={56} color={DriverColors.success} />
              <Text style={styles.successTitle}>Nạp tiền thành công</Text>
              <Text style={styles.successAmount}>+{formatVnd(creditedAmount)}</Text>
              <Text style={styles.successNote}>Số tiền đã được cộng vào số dư khả dụng.</Text>
              <PressableScale style={styles.submitBtn} onPress={() => navigation.goBack()}>
                <Text style={styles.submitText}>Về ví</Text>
              </PressableScale>
              <PressableScale style={styles.secondaryBtn} onPress={resetToInput}>
                <Text style={styles.secondaryText}>Nạp thêm</Text>
              </PressableScale>
            </View>
          ) : qrData ? (
            <View style={styles.qrSection}>
              <View style={styles.qrContainer}>
                <Image source={{ uri: qrData.qrImageUrl }} style={styles.qrImage} />
              </View>
              <SaveQrButton qrImageUrl={qrData.qrImageUrl} name={qrData.transferContent} />

              {/* Chỉ hiện thông tin chuyển khoản lấy từ server, không bao giờ dùng giá trị mặc định. */}
              <View style={styles.infoCard}>
                <InfoRow label="Số tiền" value={`${formatVnd(Number(qrData.suggestedAmount) || amount)}`} strong />
                <InfoRow label="Ngân hàng" value={qrData.bankName} />
                <InfoRow label="Chủ tài khoản" value={qrData.accountHolder} />
                <InfoRow label="Số tài khoản" value={qrData.accountNumber} mono />
                <View style={[styles.row, styles.divider]}>
                  <Text style={styles.rowLabel}>Nội dung CK</Text>
                  <View style={styles.contentBadge}>
                    <Text style={styles.contentBadgeText}>{qrData.transferContent}</Text>
                  </View>
                </View>
              </View>

              {remainingMs !== null &&
                (remainingMs > 0 ? (
                  <Text style={styles.expiryText}>
                    Mã hết hạn sau <Text style={styles.expiryTime}>{formatCountdown(remainingMs)}</Text>. Mỗi mã chỉ
                    dùng cho một lần chuyển khoản.
                  </Text>
                ) : (
                  <Text style={styles.expiryTextExpired}>
                    Mã đã hết hạn. Bấm "Đổi số tiền" để tạo mã mới trước khi chuyển khoản.
                  </Text>
                ))}

              <View style={styles.waitingRow}>
                <ActivityIndicator size="small" color={DriverColors.primary} />
                <Text style={styles.waitingText}>Đang chờ tiền về… hệ thống tự ghi nhận vài giây sau khi chuyển.</Text>
              </View>

              <PressableScale style={styles.secondaryBtn} onPress={resetToInput}>
                <Text style={styles.secondaryText}>Đổi số tiền</Text>
              </PressableScale>
            </View>
          ) : (
            <>
              <Text style={styles.amountLabel}>Số tiền muốn nạp</Text>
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

              <View style={styles.presetRow}>
                {PRESETS.map((preset) => (
                  <PressableScale
                    key={preset}
                    style={[styles.presetChip, amount === preset && styles.presetChipActive]}
                    onPress={() => setRawAmount(formatVndDigits(preset))}
                  >
                    <Text style={[styles.presetText, amount === preset && styles.presetTextActive]}>
                      {preset >= 1000000 ? `${preset / 1000000}tr` : `${preset / 1000}k`}
                    </Text>
                  </PressableScale>
                ))}
              </View>

              {(amountError || error) && (
                <View style={styles.noticeBox}>
                  <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
                  <Text style={styles.noticeText}>{amountError || error}</Text>
                </View>
              )}

              <PressableScale
                style={[styles.submitBtn, !canCreate && styles.submitBtnDisabled]}
                onPress={handleCreateQr}
                disabled={!canCreate}
              >
                {isCreating ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Tạo mã QR</Text>
                )}
              </PressableScale>

              <Text style={styles.footerText}>
                Quét mã bằng ứng dụng ngân hàng, giữ nguyên nội dung chuyển khoản. Tiền nạp vào số dư khả dụng, dùng
                để giữ tiền hàng khi nhận chuyến.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, mono, strong }: { label: string; value: string; mono?: boolean; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, mono && styles.mono, strong && styles.rowValueStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DriverColors.surface },
  flex: { flex: 1 },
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
  balanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.medium,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
  },
  balanceLabel: { fontSize: 12, color: DriverColors.muted, fontWeight: '600' },
  balanceAmount: { fontSize: 22, fontWeight: '800', color: DriverColors.heading, marginTop: 4 },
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
  presetRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: DriverRadii.small,
    borderWidth: 1,
    borderColor: DriverColors.border,
    backgroundColor: '#FFFFFF',
  },
  presetChipActive: { borderColor: DriverColors.primary, backgroundColor: '#EFF6FF' },
  presetText: { fontSize: 13, fontWeight: '700', color: DriverColors.heading },
  presetTextActive: { color: DriverColors.primary },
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
    alignSelf: 'stretch',
    backgroundColor: DriverColors.primary,
    borderRadius: DriverRadii.medium,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  submitBtnDisabled: { backgroundColor: DriverColors.border },
  submitText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  secondaryBtn: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 14, marginTop: 8 },
  secondaryText: { fontSize: 14, fontWeight: '700', color: DriverColors.primary },
  footerText: {
    fontSize: 12,
    color: DriverColors.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 20,
    paddingHorizontal: 8,
  },
  qrSection: { alignItems: 'center', marginTop: 24 },
  qrContainer: {
    width: 240,
    height: 240,
    backgroundColor: '#FFF',
    borderRadius: 32,
    borderWidth: 2,
    borderColor: DriverColors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    ...DriverShadow,
  },
  qrImage: { width: 210, height: 210, resizeMode: 'contain' },
  infoCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.large,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
    marginBottom: 16,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  rowLabel: { fontSize: 13, color: DriverColors.muted },
  rowValue: { fontSize: 13, fontWeight: 'bold', color: DriverColors.heading },
  rowValueStrong: { fontSize: 15, color: DriverColors.primary },
  mono: { fontFamily: 'monospace' },
  divider: { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12, marginBottom: 0 },
  contentBadge: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  contentBadgeText: { color: '#2563EB', fontSize: 12, fontWeight: 'bold', fontFamily: 'monospace' },
  expiryText: { width: '100%', fontSize: 12, color: DriverColors.muted, textAlign: 'center', marginBottom: 12 },
  expiryTime: { fontWeight: 'bold', color: DriverColors.heading, fontFamily: 'monospace' },
  expiryTextExpired: {
    width: '100%',
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  waitingText: { flex: 1, fontSize: 12, color: DriverColors.muted, lineHeight: 17 },
  successCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.large,
    borderWidth: 1,
    borderColor: DriverColors.border,
    padding: 24,
    marginTop: 24,
  },
  successTitle: { fontSize: 18, fontWeight: '800', color: DriverColors.heading, marginTop: 12 },
  successAmount: { fontSize: 28, fontWeight: '900', color: DriverColors.success, marginTop: 8 },
  successNote: { fontSize: 13, color: DriverColors.muted, marginTop: 8, textAlign: 'center' },
});
