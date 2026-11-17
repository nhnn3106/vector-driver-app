import React, { useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';

/**
 * Hiển thị khi tài xế đã đăng nhập nhưng iam-service chưa duyệt KYC
 * (verifyStatus PENDING/REJECTED) — chặn vào HomeTabs, xem AppNavigator.
 * Xuất hiện ngay sau khi đăng ký, và lại mỗi lần mở app trong lúc chưa được duyệt.
 */
export const VerificationPendingScreen = ({ navigation }: any) => {
  const driver = useAuthStore((state) => state.driver);
  const verifyStatus = useAuthStore((state) => state.verifyStatus);
  const rejectReason = useAuthStore((state) => state.rejectReason);
  const refreshVerifyStatus = useAuthStore((state) => state.refreshVerifyStatus);
  const logout = useAuthStore((state) => state.logout);
  const [isChecking, setIsChecking] = useState(false);

  const isRejected = verifyStatus === 'REJECTED';

  const handleRetry = async () => {
    setIsChecking(true);
    try {
      const status = await refreshVerifyStatus();
      if (status === 'PENDING') {
        Alert.alert('Vẫn đang chờ duyệt', 'Hồ sơ của bạn vẫn đang được xác minh. Vui lòng thử lại sau ít phút.');
      } else if (status === 'REJECTED') {
        Alert.alert('Hồ sơ bị từ chối', 'Xem lý do bên dưới và bấm "Nộp lại hồ sơ" để gửi lại.');
      }
      // status === 'APPROVED' cần gì thêm đâu: verifyStatus đổi trong store
      // là AppNavigator tự chuyển sang HomeTabs ngay, không cần điều hướng thủ công.
    } finally {
      setIsChecking(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc muốn đăng xuất?', [
      { text: 'Huỷ', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.header}>
        <View style={[styles.iconCircle, isRejected && styles.iconCircleRejected]}>
          <Ionicons name={isRejected ? 'close-circle' : 'time'} size={40} color="#FFFFFF" />
        </View>
        <Text style={styles.title}>{isRejected ? 'Hồ sơ chưa được duyệt' : 'Đang chờ xác minh'}</Text>
        {driver?.fullName ? <Text style={styles.subtitle}>Xin chào, {driver.fullName}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.message}>
          {isRejected
            ? 'Hồ sơ đăng ký tài xế của bạn đã bị từ chối. Vui lòng sửa theo lý do bên dưới rồi nộp lại hồ sơ.'
            : 'Hồ sơ đăng ký tài xế của bạn đang được đội ngũ Vector xác minh (giấy phép lái xe, CCCD, thông tin xe). Bạn sẽ có thể nhận chuyến ngay khi được duyệt.'}
        </Text>
        {isRejected && (
          <>
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Lý do từ chối</Text>
              <Text style={styles.reasonText}>{rejectReason || 'Không có lý do cụ thể.'}</Text>
            </View>
            <PressableScale
              activeOpacity={0.85}
              onPress={() => navigation.navigate('ResubmitDocuments')}
              style={styles.resubmitButton}
            >
              <Ionicons name="document-text-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.retryButtonText}>Nộp lại hồ sơ</Text>
            </PressableScale>
          </>
        )}

        <PressableScale
          activeOpacity={0.85}
          onPress={handleRetry}
          disabled={isChecking}
          style={styles.retryButton}
        >
          {isChecking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="refresh" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
              <Text style={styles.retryButtonText}>Kiểm tra lại</Text>
            </>
          )}
        </PressableScale>

        <PressableScale onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>Đăng xuất</Text>
        </PressableScale>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Hệ thống phân chuyến và gom đơn tự động Vector</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F8FAFC',
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
    marginBottom: 16,
  },
  reasonBox: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },
  reasonLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#B91C1C',
    marginBottom: 4,
  },
  reasonText: {
    fontSize: 14,
    color: '#7F1D1D',
    lineHeight: 20,
  },
  resubmitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DC2626',
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 12,
  },
  iconCircleRejected: {
    backgroundColor: '#DC2626',
    shadowColor: '#DC2626',
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  message: {
    fontSize: 14,
    lineHeight: 22,
    color: '#334155',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    flexDirection: 'row',
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  logoutButton: {
    alignSelf: 'center',
    marginTop: 16,
    padding: 8,
  },
  logoutButtonText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
    marginTop: 32,
  },
  footerText: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
