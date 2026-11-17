import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

import { DriverColors, DriverRadii } from '../../constants/driver-theme';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';

/**
 * Danh sách ngân hàng phổ biến, mã theo chuẩn VietQR để khớp với mã mà
 * payment-service dùng khi dựng link QR.
 */
const BANKS = [
  { code: 'MB', name: 'MBBank (Ngân hàng Quân đội)' },
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'VTB', name: 'VietinBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'VPB', name: 'VPBank' },
];

export function BankAccountsScreen() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const { bankAccounts, isLoading, fetchBankAccounts, addBankAccount } = useWalletStore();

  const walletUserId = driver?.id;
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (walletUserId) fetchBankAccounts(walletUserId);
  }, [walletUserId]);

  const canSave = accountNumber.trim().length >= 6 && accountHolder.trim().length >= 3 && !isSaving;

  const handleSave = async () => {
    if (!walletUserId || !canSave) return;
    setIsSaving(true);
    try {
      await addBankAccount(walletUserId, {
        bankCode: selectedBank.code,
        bankName: selectedBank.name,
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim(),
      });
      setAccountNumber('');
      setAccountHolder('');
      Alert.alert('Đã lưu', 'Tài khoản nhận tiền đã được thêm.');
    } catch (error: any) {
      Alert.alert('Không lưu được', error.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </PressableScale>
        <Text style={styles.headerTitle}>Tài khoản nhận tiền</Text>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {isLoading && bankAccounts.length === 0 ? (
            <ActivityIndicator color={DriverColors.primary} style={styles.loader} />
          ) : (
            bankAccounts.map((account) => (
              <View key={account.id} style={styles.accountRow}>
                <View style={styles.bankLogo}>
                  <Text style={styles.bankLogoText}>{account.bankCode}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.accountBank} numberOfLines={1}>
                    {account.bankName}
                  </Text>
                  <Text style={styles.accountMeta}>
                    {account.accountNumber} · {account.accountHolder}
                  </Text>
                </View>
                {account.isDefault && (
                  <View style={styles.defaultPill}>
                    <Text style={styles.defaultText}>Mặc định</Text>
                  </View>
                )}
              </View>
            ))
          )}

          <Text style={styles.sectionTitle}>Thêm tài khoản</Text>

          <Text style={styles.fieldLabel}>Ngân hàng</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bankPicker}>
            {BANKS.map((bank) => {
              const active = bank.code === selectedBank.code;
              return (
                <PressableScale
                  key={bank.code}
                  style={[styles.bankChip, active && styles.bankChipActive]}
                  onPress={() => setSelectedBank(bank)}
                >
                  <Text style={[styles.bankChipText, active && styles.bankChipTextActive]}>{bank.code}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
          <Text style={styles.bankHint}>{selectedBank.name}</Text>

          <Text style={styles.fieldLabel}>Số tài khoản</Text>
          <TextInput
            style={styles.input}
            value={accountNumber}
            onChangeText={(text) => setAccountNumber(text.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="Nhập số tài khoản"
            placeholderTextColor={DriverColors.muted}
          />

          <Text style={styles.fieldLabel}>Tên chủ tài khoản</Text>
          <TextInput
            style={styles.input}
            value={accountHolder}
            onChangeText={(text) => setAccountHolder(text.toUpperCase())}
            autoCapitalize="characters"
            placeholder="NGUYEN VAN A"
            placeholderTextColor={DriverColors.muted}
          />
          <Text style={styles.helper}>Tên phải khớp với tên đăng ký tại ngân hàng, không dấu.</Text>

          <PressableScale
            style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={!canSave}
          >
            {isSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Lưu tài khoản</Text>}
          </PressableScale>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  loader: { marginVertical: 24 },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.medium,
    borderWidth: 1,
    borderColor: DriverColors.border,
    padding: 14,
    marginBottom: 10,
  },
  bankLogo: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankLogoText: { fontSize: 12, fontWeight: '800', color: DriverColors.primary },
  accountBank: { fontSize: 14, fontWeight: '700', color: DriverColors.heading },
  accountMeta: { fontSize: 12, color: DriverColors.muted, marginTop: 2 },
  defaultPill: { backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  defaultText: { fontSize: 10, fontWeight: '700', color: '#047857' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: DriverColors.heading, marginTop: 24, marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: DriverColors.heading, marginTop: 14, marginBottom: 6 },
  bankPicker: { flexGrow: 0 },
  bankChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: DriverColors.border,
    backgroundColor: '#FFFFFF',
    marginRight: 8,
  },
  bankChipActive: { backgroundColor: DriverColors.primary, borderColor: DriverColors.primary },
  bankChipText: { fontSize: 12, fontWeight: '700', color: DriverColors.heading },
  bankChipTextActive: { color: '#FFFFFF' },
  bankHint: { fontSize: 12, color: DriverColors.muted, marginTop: 8 },
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: DriverRadii.small,
    borderWidth: 1,
    borderColor: DriverColors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: DriverColors.heading,
  },
  helper: { fontSize: 11, color: DriverColors.muted, marginTop: 6 },
  saveBtn: {
    backgroundColor: DriverColors.primary,
    borderRadius: DriverRadii.medium,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 24,
  },
  saveBtnDisabled: { backgroundColor: DriverColors.border },
  saveText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
