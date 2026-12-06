import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import axios from 'axios';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { PhotoUnavailableError, persistPickedPhoto } from '../../utils/pickedPhoto';
import { useOutboxStore } from '../../outbox/outboxStore';
import { manifestApi } from '../../api/manifestApi';
import { ManifestStop } from '../../types';
import { dispatchSocketService } from '../../services/DispatchSocketService';
import { useAuthStore } from '../../store/useAuthStore';
import { EvidencePhotoPreview } from '../../components/EvidencePhotoPreview';
import { recordCapture } from '../../services/evidenceCapture';
import { buildStampLines, CaptureMeta } from '../../utils/evidenceStamp';

// Phải khớp dispatcher-service DELIVERY_FAILURE_REASONS.
const REASONS: { value: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'RECIPIENT_UNREACHABLE', label: 'Không liên lạc được người nhận', icon: 'call-outline' },
  { value: 'RECIPIENT_RESCHEDULED', label: 'Người nhận hẹn giao lại hôm khác', icon: 'calendar-outline' },
  { value: 'WRONG_ADDRESS', label: 'Sai hoặc không tìm thấy địa chỉ', icon: 'location-outline' },
  { value: 'RECIPIENT_REFUSED', label: 'Người nhận từ chối nhận hàng', icon: 'hand-left-outline' },
  { value: 'OTHER', label: 'Lý do khác', icon: 'ellipsis-horizontal-circle-outline' },
];

// Mặc định của dispatcher-service FAILED_DELIVERY_MIN_WAIT_SECONDS. Server mới
// là nơi chặn; nếu server báo còn thiếu giờ chờ thì đếm lại theo số server trả.
const MIN_WAIT_SECONDS = 300;

const allowedAtFrom = (arrivedAt?: string | null): number | null => {
  const time = arrivedAt ? new Date(arrivedAt).getTime() : NaN;
  return Number.isFinite(time) ? time + MIN_WAIT_SECONDS * 1000 : null;
};

const formatCountdown = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Số giây còn phải chờ nếu server từ chối vì báo quá sớm (422 FAILED_DELIVERY_TOO_EARLY). */
const tooEarlyRemainingSeconds = (httpStatus?: number, serverResponse?: string): number | null => {
  if (httpStatus !== 422 || !serverResponse?.includes('FAILED_DELIVERY_TOO_EARLY')) return null;
  const match = serverResponse.match(/"remainingSeconds":(\d+)/);
  return match ? Number(match[1]) : MIN_WAIT_SECONDS;
};

/**
 * Tài xế đã tới điểm giao nhưng không giao được (không có người nhận...).
 * Bắt buộc chọn lý do, chụp ảnh hiện trường bằng camera (không chọn ảnh có
 * sẵn) và chờ đủ MIN_WAIT_SECONDS kể từ lúc xác nhận đã đến; server đánh dấu
 * điểm giao FAILED và tự chèn điểm hoàn hàng về chỗ lấy vào cuối tuyến.
 */
export const FailedDeliveryScreen = ({ route, navigation }: any) => {
  const { stop } = route.params as { stop: ManifestStop };
  const [reason, setReason] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageAspect, setImageAspect] = useState<number | null>(null);
  const [capture, setCapture] = useState<CaptureMeta | null>(null);
  const driver = useAuthStore((state) => state.driver);
  const vehicle = useAuthStore((state) => state.vehicle);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInFlight = useRef(false);
  const [allowedAt, setAllowedAt] = useState<number | null>(() => allowedAtFrom(stop.actualArrivalAt));
  const [now, setNow] = useState(() => Date.now());

  const remainingSeconds = allowedAt ? Math.max(0, Math.ceil((allowedAt - now) / 1000)) : 0;
  const waiting = remainingSeconds > 0;
  const needsNotes = reason === 'OTHER' && !notes.trim();
  const canSubmit = !!reason && !!imageUri && !needsNotes && !isSubmitting && !waiting;

  // Stop truyền qua navigation có thể chưa có mốc ARRIVED của server: lấy lại
  // bản mới nhất. Không lấy được (mất mạng) thì để server quyết khi đồng bộ.
  useEffect(() => {
    let cancelled = false;
    manifestApi.getManifestById(stop.manifestId)
      .then((manifest) => {
        const fresh = manifest?.stops?.find((s: ManifestStop) => s.id === stop.id);
        const next = allowedAtFrom(fresh?.actualArrivalAt);
        if (!cancelled && next) setAllowedAt(next);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [stop.id, stop.manifestId]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const goHome = () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] });

  // Doanh nghiệp huỷ đơn ngay lúc tài xế đang ở màn này: điểm giao đã bị thay
  // bằng điểm hoàn hàng, báo thất bại nữa là thừa.
  useEffect(() => {
    const unsubscribe = dispatchSocketService.onManifestUpdated((manifest) => {
      if (submitInFlight.current) return;
      const updatedStop = manifest?.stops?.find((s: ManifestStop) => s.id === stop.id);
      if (!updatedStop || updatedStop.status === 'CANCELED') {
        Alert.alert('Đơn hàng đã thay đổi', 'Điểm giao này vừa được cập nhật (có thể doanh nghiệp đã yêu cầu hoàn hàng). Vui lòng quay về trang chủ.', [
          { text: 'Đã hiểu', onPress: goHome },
        ]);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop.id]);

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền mở máy ảnh để chụp ảnh hiện trường.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.8 });
    if (!result.canceled && result.assets && result.assets[0]) {
      const asset = result.assets[0];
      recordCapture(driver?.id, (meta) =>
        setCapture((prev) => (meta.latitude === undefined || prev?.capturedAt === meta.capturedAt ? meta : prev)));
      setImageAspect(asset.width && asset.height ? asset.width / asset.height : null);
      // Keep our own copy: the picker's cache file can be purged by Android.
      setImageUri(await persistPickedPhoto(asset.uri, true));
    }
  };

  const removePhoto = () => {
    setImageUri(null);
    setCapture(null);
  };

  const stampLines = buildStampLines({
    stopType: stop.stopType,
    failedDelivery: true,
    capturedAt: capture ? new Date(capture.capturedAt) : new Date(),
    latitude: capture?.latitude,
    longitude: capture?.longitude,
    address: stop.address,
    packageCodes: stop.packageCodes,
    orderCode: stop.orderCode,
    driverName: driver?.fullName,
    plateNumber: vehicle?.plateNumber,
  });

  const submit = async () => {
    if (!reason || !imageUri || submitInFlight.current) return;
    submitInFlight.current = true;
    setIsSubmitting(true);
    try {
      const record = await useOutboxStore.getState().enqueueFailure(stop, imageUri, reason, notes.trim() || undefined, capture ?? undefined);
      await useOutboxStore.getState().sync();
      const current = useOutboxStore.getState().records.find((item) => item.id === record.id);
      const tooEarly = tooEarlyRemainingSeconds(current?.lastHttpStatus, current?.lastServerResponse);
      if (current && tooEarly !== null) {
        // Bỏ bản ghi bị từ chối để không treo cảnh báo ở trang chủ; tài xế gửi
        // lại (bản ghi mới) khi hết giờ chờ, ảnh vẫn giữ trên màn hình.
        await useOutboxStore.getState().discard(current.id);
        submitInFlight.current = false;
        setNow(Date.now());
        setAllowedAt(Date.now() + tooEarly * 1000);
        Alert.alert('Chưa đủ thời gian chờ', current.lastError || 'Vui lòng chờ thêm tại điểm giao.');
        return;
      }
      if (current?.state !== 'SYNCED') {
        submitInFlight.current = false;
        const needsReview = current?.state === 'FAILED' || current?.state === 'NEEDS_USER_ACTION';
        Alert.alert(
          needsReview ? 'Cần kiểm tra lại' : 'Đang chờ đồng bộ',
          needsReview
            ? current?.lastError || 'Máy chủ không nhận thao tác. Vui lòng xem lại tuyến.'
            : 'Ảnh và lý do đã được lưu trên máy. Hệ thống sẽ gửi khi có mạng; điểm hoàn hàng xuất hiện sau khi máy chủ xác nhận.',
          [{ text: 'Về trang chủ', onPress: goHome }],
        );
        return;
      }
      Alert.alert(
        'Đã ghi nhận giao không thành công',
        'Điểm hoàn hàng về chỗ lấy đã được thêm vào cuối lộ trình. Hãy tiếp tục các điểm còn lại.',
        [{ text: 'Tiếp tục lộ trình', onPress: goHome }],
        { cancelable: false },
      );
    } catch (e: any) {
      submitInFlight.current = false;
      if (axios.isAxiosError(e) && e.response?.status === 409) {
        Alert.alert('Đơn hàng đã thay đổi', 'Điểm giao này không còn ở trạng thái chờ giao. Vui lòng quay về trang chủ.', [
          { text: 'Đã hiểu', onPress: goHome },
        ]);
      } else if (e instanceof PhotoUnavailableError) {
        removePhoto();
        Alert.alert('Cần chụp lại ảnh', e.message);
      } else {
        Alert.alert('Lỗi', e.message || 'Không thể ghi nhận giao không thành công.');
      }
    } finally {
      if (!submitInFlight.current) setIsSubmitting(false);
    }
  };

  const handleSubmit = () => {
    if (waiting) {
      Alert.alert('Chưa đủ thời gian chờ', `Hãy chờ và gọi người nhận thêm ${formatCountdown(remainingSeconds)} nữa trước khi báo không giao được.`);
      return;
    }
    if (!reason) {
      Alert.alert('Chưa chọn lý do', 'Vui lòng chọn lý do không giao được.');
      return;
    }
    if (!imageUri) {
      Alert.alert('Chưa có ảnh', 'Vui lòng chụp ảnh hiện trường tại điểm giao.');
      return;
    }
    if (needsNotes) {
      Alert.alert('Thiếu ghi chú', 'Vui lòng ghi rõ lý do khi chọn "Lý do khác".');
      return;
    }
    Alert.alert(
      'Xác nhận không giao được?',
      'Hàng sẽ được hoàn về điểm lấy hàng. Thao tác này không thể hoàn tác.',
      [
        { text: 'Huỷ', style: 'cancel' },
        { text: 'Xác nhận', style: 'destructive', onPress: () => void submit() },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Không giao được hàng</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.infoBanner}>
          <Text style={styles.infoTitle}>Mã vận đơn: {stop.orderCode || stop.orderId}</Text>
          <Text style={styles.infoAddress}>{stop.address}</Text>
          <Text style={styles.infoHint}>
            Hãy thử gọi người nhận trước khi báo. Sau khi xác nhận, hàng sẽ được hoàn về điểm lấy ở cuối lộ trình.
          </Text>
        </View>

        {waiting && (
          <View style={styles.waitBanner}>
            <Ionicons name="time-outline" size={22} color="#92400E" />
            <View style={{ flex: 1 }}>
              <Text style={styles.waitTitle}>Chờ người nhận thêm {formatCountdown(remainingSeconds)}</Text>
              <Text style={styles.waitHint}>
                Phải chờ tại điểm giao ít nhất {MIN_WAIT_SECONDS / 60} phút kể từ lúc xác nhận đã đến mới được báo không giao được. Trong lúc chờ, hãy gọi cho người nhận.
              </Text>
            </View>
          </View>
        )}

        <Text style={styles.sectionLabel}>LÝ DO *</Text>
        <View style={styles.reasonList}>
          {REASONS.map((item) => {
            const selected = reason === item.value;
            return (
              <PressableScale
                key={item.value}
                activeOpacity={0.85}
                onPress={() => setReason(item.value)}
                style={[styles.reasonRow, selected && styles.reasonRowSelected]}
              >
                <Ionicons name={item.icon} size={20} color={selected ? '#B91C1C' : '#475569'} />
                <Text style={[styles.reasonText, selected && styles.reasonTextSelected]}>{item.label}</Text>
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={selected ? '#B91C1C' : '#94A3B8'}
                />
              </PressableScale>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Ảnh hiện trường *</Text>
        {imageUri ? (
          <EvidencePhotoPreview uri={imageUri} aspectRatio={imageAspect} lines={stampLines} onRemove={removePhoto} />
        ) : (
          <PressableScale activeOpacity={0.85} onPress={handleTakePhoto} style={styles.photoButton}>
            <Ionicons name="camera" size={32} color="#B91C1C" />
            <Text style={styles.photoButtonText}>Chụp ảnh hiện trường</Text>
            <Text style={styles.photoButtonHint}>Chỉ nhận ảnh chụp trực tiếp tại điểm giao</Text>
          </PressableScale>
        )}

        <Text style={styles.sectionLabel}>GHI CHÚ{reason === 'OTHER' ? ' *' : ' (NẾU CÓ)'}</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Vd. đã gọi 3 lần không nghe máy, bảo vệ không cho vào..."
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
        />

        <PressableScale
          activeOpacity={0.85}
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : waiting ? (
            <>
              <Ionicons name="time-outline" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>Chờ người nhận {formatCountdown(remainingSeconds)}</Text>
            </>
          ) : (
            <>
              <Ionicons name="return-down-back" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>Xác nhận không giao được</Text>
            </>
          )}
        </PressableScale>
      </ScrollView>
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
  container: { padding: 16, gap: 16 },
  infoBanner: {
    backgroundColor: '#FEF2F2',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  infoTitle: { fontSize: 13, fontWeight: '800', color: '#991B1B' },
  infoAddress: { fontSize: 12, color: '#B91C1C', marginTop: 3 },
  infoHint: { fontSize: 12, color: '#7F1D1D', marginTop: 8, lineHeight: 18 },
  sectionLabel: { fontSize: 11, fontWeight: '800', color: '#475569', letterSpacing: 0.4 },
  reasonList: { gap: 8 },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  reasonRowSelected: { borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' },
  reasonText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#334155' },
  reasonTextSelected: { color: '#991B1B', fontWeight: '700' },
  waitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFBEB',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  waitTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
  waitHint: { fontSize: 12, color: '#78350F', marginTop: 3, lineHeight: 17 },
  photoButton: {
    height: 120,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoButtonText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  photoButtonHint: { fontSize: 11, color: '#64748B' },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    minHeight: 80,
    textAlignVertical: 'top',
    fontSize: 13,
    color: '#0F172A',
  },
  submitButton: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    gap: 8,
  },
  submitButtonDisabled: { backgroundColor: '#94A3B8' },
  submitButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
});
