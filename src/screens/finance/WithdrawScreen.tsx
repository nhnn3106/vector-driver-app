import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii } from '../../constants/driver-theme';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function WithdrawScreen() {
  const navigation = useNavigation<any>();
  const balance = 1250000;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rút tiền về thẻ</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.content}>
        <View style={styles.bankCard}>
          <Text style={styles.bankCardLabel}>Tài khoản nhận</Text>
          <View style={styles.bankCardInner}>
            <View style={styles.bankInfo}>
              <View style={styles.bankLogo}>
                <Text style={styles.bankLogoText}>VCB</Text>
              </View>
              <View>
                <Text style={styles.bankName}>Vietcombank</Text>
                <Text style={styles.bankNumber}>**** **** 9821</Text>
              </View>
            </View>
            <TouchableOpacity>
              <Text style={styles.changeBtnText}>Thay đổi</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.amountLabel}>Số tiền muốn rút</Text>
        <View style={styles.inputContainer}>
          <Text style={styles.currencySymbol}>đ</Text>
          <TextInput 
            style={styles.amountInput}
            placeholder="0"
            keyboardType="number-pad"
            placeholderTextColor={DriverColors.muted}
          />
        </View>

        <View style={styles.balanceRow}>
          <Text style={styles.balanceText}>Khả dụng: <Text style={styles.balanceHighlight}>{balance.toLocaleString('vi-VN')} đ</Text></Text>
          <TouchableOpacity style={styles.withdrawAllBtn}>
            <Text style={styles.withdrawAllText}>Rút toàn bộ</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.feeCard}>
          <Text style={styles.feeLabel}>Phí giao dịch</Text>
          <Text style={styles.feeValue}>Miễn phí</Text>
        </View>

        <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.primaryBtnText}>Xác nhận rút tiền</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DriverColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: DriverColors.border,
  },
  backBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: DriverColors.heading,
  },
  placeholder: {
    width: 32,
  },
  content: {
    padding: 20,
  },
  bankCard: {
    backgroundColor: DriverColors.surface,
    borderRadius: DriverRadii.large,
    padding: 16,
    marginBottom: 24,
  },
  bankCardLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: DriverColors.muted,
    marginBottom: 12,
  },
  bankCardInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bankInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bankLogo: {
    width: 40,
    height: 40,
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankLogoText: {
    color: '#166534',
    fontWeight: 'black',
    fontSize: 12,
  },
  bankName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: DriverColors.heading,
  },
  bankNumber: {
    fontSize: 12,
    color: DriverColors.muted,
    fontFamily: 'monospace',
    marginTop: 2,
  },
  changeBtnText: {
    color: DriverColors.primary,
    fontSize: 13,
    fontWeight: 'bold',
  },
  amountLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: DriverColors.heading,
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: DriverColors.border,
    paddingBottom: 8,
    marginBottom: 12,
  },
  currencySymbol: {
    fontSize: 24,
    fontWeight: 'bold',
    color: DriverColors.muted,
    marginRight: 12,
  },
  amountInput: {
    flex: 1,
    fontSize: 36,
    fontWeight: '900',
    color: DriverColors.heading,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 32,
  },
  balanceText: {
    fontSize: 13,
    color: DriverColors.muted,
  },
  balanceHighlight: {
    fontWeight: 'bold',
    color: DriverColors.heading,
  },
  withdrawAllBtn: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  withdrawAllText: {
    color: DriverColors.primary,
    fontSize: 12,
    fontWeight: 'bold',
  },
  feeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: DriverColors.surface,
    padding: 16,
    borderRadius: DriverRadii.medium,
    marginBottom: 32,
  },
  feeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: DriverColors.heading,
  },
  feeValue: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#059669',
  },
  primaryBtn: {
    backgroundColor: DriverColors.primary,
    paddingVertical: 16,
    borderRadius: DriverRadii.large,
    alignItems: 'center',
    shadowColor: DriverColors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
