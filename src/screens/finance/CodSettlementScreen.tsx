import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DriverColors, DriverRadii, DriverShadow } from '../../constants/driver-theme';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../store/useAuthStore';
import { useWalletStore } from '../../store/useWalletStore';

export function CodSettlementScreen() {
  const navigation = useNavigation<any>();
  const driver = useAuthStore((state) => state.driver);
  const { wallet, codQrData, isLoading, fetchCodQr, fetchWallet } = useWalletStore();

  const driverId = driver?.id || driver?.userId || '6';

  useEffect(() => {
    if (driverId) {
      fetchCodQr(driverId);
      fetchWallet(driverId, true);
    }
  }, [driverId]);

  const codHolding = codQrData?.amountToSettle ?? wallet?.codHoldingBalance ?? 0;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={DriverColors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Quyết toán COD</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.content}>
        <Text style={styles.label}>Số tiền cần thanh toán</Text>
        <Text style={styles.amount}>{codHolding.toLocaleString('vi-VN')} <Text style={styles.currency}>đ</Text></Text>

        <View style={styles.qrContainer}>
          {isLoading && !codQrData ? (
            <ActivityIndicator size="large" color={DriverColors.primary} />
          ) : codQrData?.qrImageUrl ? (
            <Image source={{ uri: codQrData.qrImageUrl }} style={styles.qrImage} />
          ) : (
            <View style={styles.qrDashed}>
              <Ionicons name="qr-code-outline" size={160} color={DriverColors.heading} />
              <View style={styles.qrBadge}>
                <Text style={styles.qrBadgeText}>VietQR</Text>
              </View>
            </View>
          )}
        </View>

        <View style={styles.infoCard}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Ngân hàng</Text>
            <Text style={styles.rowValue}>{codQrData?.bankName || 'MBBank'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Chủ tài khoản</Text>
            <Text style={styles.rowValue}>{codQrData?.accountHolder || 'CONG TY CP VECTOR LOGISTICS'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Số tài khoản</Text>
            <Text style={[styles.rowValue, styles.mono]}>{codQrData?.accountNumber || '0987654321'}</Text>
          </View>
          <View style={[styles.row, styles.divider]}>
            <Text style={styles.rowLabel}>Nội dung CK</Text>
            <View style={styles.contentBadge}>
              <Text style={styles.contentBadgeText}>{codQrData?.transferContent || `VEC COD ${driverId}`}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.footerText}>
          Quét mã QR bằng ứng dụng ngân hàng. Hệ thống sẽ tự động gạch nợ COD trong 5 giây sau khi chuyển khoản thành công.
        </Text>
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
    padding: 24,
    alignItems: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: DriverColors.muted,
    marginBottom: 8,
  },
  amount: {
    fontSize: 36,
    fontWeight: '900',
    color: DriverColors.heading,
    marginBottom: 32,
  },
  currency: {
    fontSize: 20,
  },
  qrContainer: {
    width: 240,
    height: 240,
    backgroundColor: '#FFF',
    borderRadius: 32,
    borderWidth: 2,
    borderColor: DriverColors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
    ...DriverShadow,
  },
  qrImage: {
    width: 210,
    height: 210,
    resizeMode: 'contain',
  },
  qrDashed: {
    borderWidth: 4,
    borderColor: '#E0E7FF',
    borderStyle: 'dashed',
    borderRadius: 24,
    padding: 16,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBadge: {
    position: 'absolute',
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  qrBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  infoCard: {
    width: '100%',
    backgroundColor: DriverColors.surface,
    borderRadius: DriverRadii.large,
    padding: 16,
    borderWidth: 1,
    borderColor: DriverColors.border,
    marginBottom: 24,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rowLabel: {
    fontSize: 13,
    color: DriverColors.muted,
  },
  rowValue: {
    fontSize: 13,
    fontWeight: 'bold',
    color: DriverColors.heading,
  },
  mono: {
    fontFamily: 'monospace',
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 12,
    marginBottom: 0,
  },
  contentBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  contentBadgeText: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: 'bold',
    fontFamily: 'monospace',
  },
  footerText: {
    fontSize: 12,
    color: DriverColors.muted,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 16,
  },
});
