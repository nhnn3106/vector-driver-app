import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { AppNotification, notificationApi } from '../../api/notificationApi';
import { useNotificationStore } from '../../store/useNotificationStore';
import { pricingButtonLabel, pricingSectionOf } from '../../utils/pricingNotice';

/**
 * Toàn văn một thông báo. Danh sách / push chỉ có tóm tắt; thông báo dài (vd.
 * đổi bảng giá liệt kê mọi mục cũ → mới và thu nhập theo hạng) đọc hết ở đây.
 * Nhận `notificationId` (từ danh sách hoặc từ push); mở màn = đã đọc.
 */
export const NotificationDetailScreen = ({ navigation, route }: any) => {
  const notificationId: string | undefined = route?.params?.notificationId;
  const markAsRead = useNotificationStore((state) => state.markAsRead);
  const [notification, setNotification] = useState<AppNotification | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!notificationId) {
      setError('Không tìm thấy thông báo.');
      return;
    }
    let cancelled = false;
    notificationApi
      .getNotification(notificationId)
      .then((result) => {
        if (cancelled) return;
        setNotification(result);
        if (!result.read) void markAsRead(result._id);
      })
      .catch(() => {
        if (!cancelled) setError('Không tải được thông báo.');
      });
    return () => {
      cancelled = true;
    };
  }, [notificationId]);

  const pricingSection = pricingSectionOf(notification);
  const claimId =
    notification?.data?.kind === 'PARCEL_CLAIM' && typeof notification.data.claimId === 'string'
      ? notification.data.claimId
      : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Chi tiết thông báo</Text>
        <View style={{ width: 30 }} />
      </View>

      {error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={36} color="#E11D48" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : !notification ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>{notification.title}</Text>
          <Text style={styles.time}>{new Date(notification.createdAt).toLocaleString('vi-VN')}</Text>
          <Text style={styles.body} selectable>
            {notification.detail || notification.body}
          </Text>
          {pricingSection && (
            <PressableScale
              style={styles.primaryButton}
              onPress={() => navigation.navigate('Pricing', { section: pricingSection })}
            >
              <Ionicons name="pricetags-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>{pricingButtonLabel(pricingSection)}</Text>
            </PressableScale>
          )}
          {claimId && (
            <PressableScale
              style={styles.primaryButton}
              onPress={() => navigation.navigate('ClaimDetail', { claimId })}
            >
              <Ionicons name="document-text-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Xem hồ sơ khiếu nại</Text>
            </PressableScale>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  errorText: { fontSize: 13, color: '#475569', textAlign: 'center' },
  content: {
    margin: 16,
    padding: 18,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  time: { fontSize: 11, color: '#94A3B8' },
  body: { fontSize: 14, lineHeight: 21, color: '#334155', marginTop: 8 },
  primaryButton: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
