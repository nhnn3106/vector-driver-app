import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ActivityIndicator, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { DriverColors, DriverRadii, DriverShadow } from '@/constants/driver-theme';
import { findDemoOrderById } from '@/features/order-discovery/data/demoOrders';
import { DemoOrderStatus } from '@/features/order-discovery/types';
import { UploadService } from '@/services/uploadService';

const numberFormatter = new Intl.NumberFormat('vi-VN');

const statusCopy: Record<DemoOrderStatus, { label: string; action?: string; next?: DemoOrderStatus }> = {
  available: { label: 'Sẵn sàng nhận', action: 'Nhận đơn', next: 'accepted' },
  accepted: { label: 'Đã nhận đơn', action: 'Đã lấy hàng', next: 'in-transit' },
  'in-transit': { label: 'Đang giao', action: 'Xác nhận đã giao', next: 'delivered' },
  delivered: { label: 'Đã hoàn thành' },
};

export default function TaskDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const order = findDemoOrderById(id);
  const [status, setStatus] = useState<DemoOrderStatus>(order?.status ?? 'available');
  const [isUploading, setIsUploading] = useState(false);

  const handleAction = async () => {
    const current = statusCopy[status];
    if (!current.next) return;

    // Yêu cầu chụp ảnh cho "Đã lấy hàng" (accepted -> in-transit) và "Xác nhận đã giao" (in-transit -> delivered)
    if (status === 'accepted' || status === 'in-transit') {
      try {
        const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
        if (cameraStatus !== 'granted') {
          Alert.alert('Quyền truy cập bị từ chối', 'Ứng dụng cần quyền sử dụng máy ảnh để chụp bằng chứng.');
          return;
        }

        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.7,
        });

        if (result.canceled || !result.assets || result.assets.length === 0) {
          return; // Tài xế huỷ chụp ảnh
        }

        setIsUploading(true);
        const imageUri = result.assets[0].uri;
        const uploadType = status === 'accepted' ? 'pickup' : 'delivery';
        
        // Gọi upload service
        const fileUrl = await UploadService.uploadImage(imageUri, order?.id || 'demo-order', uploadType);
        
        console.log(`Evidence uploaded successfully to: ${fileUrl}`);
        
        // Cập nhật trạng thái
        setStatus(current.next);
      } catch (error) {
        console.error('Upload error:', error);
        Alert.alert('Lỗi', 'Không thể tải ảnh lên. Vui lòng thử lại.');
      } finally {
        setIsUploading(false);
      }
    } else {
      setStatus(current.next);
    }
  };

  if (!order) {
    return (
      <SafeAreaView edges={['top']} style={styles.safeArea}>
        <View style={styles.notFound}>
          <View style={styles.notFoundIcon}>
            <Ionicons name="map-outline" size={42} color={DriverColors.primary} />
          </View>
          <Text style={styles.notFoundTitle}>Không tìm thấy đơn</Text>
          <Text style={styles.notFoundDescription}>Đơn demo này không còn trong danh sách hiện tại.</Text>
          <Pressable onPress={() => router.back()} style={({ pressed }) => [styles.backToOrders, pressed && styles.buttonPressed]}>
            <Text style={styles.backToOrdersText}>Quay lại nhận đơn</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const current = statusCopy[status];
  const progress = status === 'available' ? 0 : status === 'accepted' ? 1 : status === 'in-transit' ? 2 : 3;

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.navigation}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, pressed && styles.buttonPressed]}>
            <Ionicons name="arrow-back" size={22} color={DriverColors.heading} />
          </Pressable>
          <Text style={styles.navigationTitle}>Chi tiết đơn</Text>
          <View style={styles.navigationSpacer} />
        </View>

        <View style={styles.hero}>
          <View>
            <Text style={styles.orderId}>{order.id}</Text>
            <Text style={styles.heroTitle}>Chuyến {order.tripDistanceKm.toFixed(1)} km</Text>
          </View>
          <View style={styles.statusPill}>
            <View style={styles.statusDot} />
            <Text style={styles.statusText}>{current.label}</Text>
          </View>
        </View>

        <View style={styles.earningsPanel}>
          <View>
            <Text style={styles.earningsLabel}>Thu nhập dự kiến</Text>
            <Text style={styles.earningsValue}>{numberFormatter.format(order.payoutVnd)} đ</Text>
          </View>
          <View style={styles.earningsIcon}>
            <Ionicons name="cash-outline" size={24} color={DriverColors.primary} />
          </View>
        </View>

        <View style={styles.progressRow}>
          {['Nhận đơn', 'Lấy hàng', 'Đang giao', 'Hoàn tất'].map((label, index) => (
            <View key={label} style={styles.progressItem}>
              <View style={[styles.progressDot, index <= progress && styles.progressDotActive]}>
                {index < progress && <Ionicons name="checkmark" size={12} color={DriverColors.background} />}
              </View>
              {index < 3 && <View style={[styles.progressLine, index < progress && styles.progressLineActive]} />}
              <Text style={[styles.progressLabel, index <= progress && styles.progressLabelActive]}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lộ trình</Text>
          <View style={styles.routeCard}>
            <View style={styles.routeMarkers}>
              <View style={styles.pickupDot} />
              <View style={styles.routeLine} />
              <View style={styles.dropoffDot} />
            </View>
            <View style={styles.routeText}>
              <View>
                <Text style={styles.routeLabel}>Điểm lấy hàng</Text>
                <Text style={styles.routeAddress}>{order.pickupAddress}</Text>
              </View>
              <View style={styles.dropoffBlock}>
                <Text style={styles.routeLabel}>Điểm giao hàng</Text>
                <Text style={styles.routeAddress}>{order.dropoffAddress}</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Thông tin chuyến</Text>
          <View style={styles.infoList}>
            <InfoRow icon="navigate-outline" label="Đến điểm lấy" value={`~${order.distanceToPickupKm.toFixed(1)} km`} />
            <InfoRow icon="car-outline" label="Phương tiện" value={order.vehicle} />
            <InfoRow icon={order.service === 'Giao hàng' ? 'cube-outline' : 'person-outline'} label="Dịch vụ" value={order.service} />
            <InfoRow icon="person-outline" label="Liên hệ" value={order.recipientName} isLast />
          </View>
        </View>

        {order.note && (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={19} color={DriverColors.primary} />
            <Text style={styles.noteText}>{order.note}</Text>
          </View>
        )}
      </ScrollView>

      {current.action ? (
        <View style={styles.actionArea}>
          <Pressable
            onPress={handleAction}
            disabled={isUploading}
            style={({ pressed }) => [styles.primaryAction, pressed && styles.buttonPressed, isUploading && styles.buttonDisabled]}
          >
            {isUploading ? (
              <ActivityIndicator color={DriverColors.background} size="small" style={{ marginRight: 9 }} />
            ) : null}
            <Text style={styles.primaryActionText}>{isUploading ? 'Đang xử lý...' : current.action}</Text>
            {!isUploading && <Ionicons name="arrow-forward" size={20} color={DriverColors.background} />}
          </Pressable>
        </View>
      ) : (
        <View style={styles.completedArea}>
          <Ionicons name="checkmark-circle" size={20} color={DriverColors.success} />
          <Text style={styles.completedText}>Đơn demo đã hoàn thành</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

function InfoRow({ icon, label, value, isLast = false }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; isLast?: boolean }) {
  return (
    <View style={[styles.infoRow, isLast && styles.infoRowLast]}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={18} color={DriverColors.primary} />
      </View>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: DriverColors.surface },
  content: { paddingBottom: 110 },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, backgroundColor: DriverColors.background },
  backButton: { alignItems: 'center', justifyContent: 'center', width: 42, height: 42, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.pill },
  navigationTitle: { color: DriverColors.heading, fontSize: 16, fontWeight: '800' },
  navigationSpacer: { width: 42 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 20, backgroundColor: DriverColors.background },
  orderId: { marginBottom: 5, color: DriverColors.primary, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { color: DriverColors.heading, fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  statusPill: { flexDirection: 'row', alignItems: 'center', marginTop: 3, paddingHorizontal: 10, paddingVertical: 8, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.surface },
  statusDot: { width: 8, height: 8, marginRight: 6, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.success },
  statusText: { color: DriverColors.body, fontSize: 12, fontWeight: '800' },
  earningsPanel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 20, marginTop: 16, padding: 18, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.medium, backgroundColor: DriverColors.background, ...DriverShadow },
  earningsLabel: { marginBottom: 5, color: DriverColors.body, fontSize: 14, fontWeight: '700' },
  earningsValue: { color: DriverColors.primary, fontSize: 26, fontWeight: '800' },
  earningsIcon: { alignItems: 'center', justifyContent: 'center', width: 46, height: 46, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.surface },
  progressRow: { flexDirection: 'row', paddingHorizontal: 28, paddingTop: 30, paddingBottom: 8 },
  progressItem: { flex: 1, alignItems: 'center', position: 'relative' },
  progressDot: { zIndex: 1, alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderWidth: 2, borderColor: DriverColors.border, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.background },
  progressDotActive: { borderColor: DriverColors.primary, backgroundColor: DriverColors.primary },
  progressLine: { position: 'absolute', top: 10, left: '50%', width: '100%', height: 2, backgroundColor: DriverColors.border },
  progressLineActive: { backgroundColor: DriverColors.primary },
  progressLabel: { marginTop: 7, color: DriverColors.muted, fontSize: 10, fontWeight: '700', textAlign: 'center' },
  progressLabelActive: { color: DriverColors.primary },
  section: { marginTop: 28, paddingHorizontal: 20 },
  sectionTitle: { marginBottom: 12, color: DriverColors.heading, fontSize: 17, fontWeight: '800' },
  routeCard: { flexDirection: 'row', padding: 18, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.medium, backgroundColor: DriverColors.background },
  routeMarkers: { alignItems: 'center', width: 22, marginRight: 12 },
  pickupDot: { width: 12, height: 12, borderWidth: 3, borderColor: DriverColors.primary, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.background },
  routeLine: { width: 2, flex: 1, minHeight: 52, marginVertical: 6, backgroundColor: DriverColors.border },
  dropoffDot: { width: 12, height: 12, borderRadius: DriverRadii.pill, backgroundColor: DriverColors.success },
  routeText: { flex: 1, justifyContent: 'space-between' },
  routeLabel: { marginBottom: 4, color: DriverColors.muted, fontSize: 12, fontWeight: '800' },
  routeAddress: { color: DriverColors.heading, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  dropoffBlock: { marginTop: 26 },
  infoList: { paddingHorizontal: 16, borderWidth: 1, borderColor: DriverColors.border, borderRadius: DriverRadii.medium, backgroundColor: DriverColors.background },
  infoRow: { flexDirection: 'row', alignItems: 'center', minHeight: 58, borderBottomWidth: 1, borderBottomColor: DriverColors.border },
  infoRowLast: { borderBottomWidth: 0 },
  infoIcon: { alignItems: 'center', justifyContent: 'center', width: 31 },
  infoLabel: { flex: 1, marginLeft: 8, color: DriverColors.body, fontSize: 14, fontWeight: '600' },
  infoValue: { maxWidth: '45%', color: DriverColors.heading, fontSize: 14, fontWeight: '800', textAlign: 'right' },
  note: { flexDirection: 'row', marginHorizontal: 20, marginTop: 18, padding: 14, borderRadius: DriverRadii.small, backgroundColor: DriverColors.background },
  noteText: { flex: 1, marginLeft: 8, color: DriverColors.body, fontSize: 14, lineHeight: 20 },
  actionArea: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18, borderTopWidth: 1, borderTopColor: DriverColors.border, backgroundColor: DriverColors.background },
  primaryAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 54, borderRadius: DriverRadii.medium, backgroundColor: DriverColors.primary, ...DriverShadow },
  primaryActionText: { marginRight: 9, color: DriverColors.background, fontSize: 16, fontWeight: '800' },
  completedArea: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 20, borderTopWidth: 1, borderTopColor: DriverColors.border, backgroundColor: DriverColors.background },
  completedText: { marginLeft: 8, color: DriverColors.heading, fontSize: 15, fontWeight: '800' },
  buttonPressed: { opacity: 0.86, transform: [{ scale: 0.98 }] },
  buttonDisabled: { opacity: 0.6 },
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, backgroundColor: DriverColors.background },
  notFoundIcon: { alignItems: 'center', justifyContent: 'center', width: 90, height: 90, marginBottom: 22, borderRadius: DriverRadii.large, backgroundColor: DriverColors.surface },
  notFoundTitle: { color: DriverColors.heading, fontSize: 22, fontWeight: '800' },
  notFoundDescription: { marginTop: 8, color: DriverColors.body, fontSize: 15, lineHeight: 22, textAlign: 'center' },
  backToOrders: { marginTop: 24, paddingHorizontal: 18, paddingVertical: 13, borderRadius: DriverRadii.small, backgroundColor: DriverColors.primary },
  backToOrdersText: { color: DriverColors.background, fontSize: 15, fontWeight: '800' },
});
