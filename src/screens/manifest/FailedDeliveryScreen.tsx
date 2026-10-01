import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import axios from 'axios';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { PhotoUnavailableError, persistPickedPhoto } from '../../utils/pickedPhoto';
import { useOutboxStore } from '../../outbox/outboxStore';
import { ManifestStop } from '../../types';
import { dispatchSocketService } from '../../services/DispatchSocketService';

// Phải khớp dispatcher-service DELIVERY_FAILURE_REASONS.
const REASONS: { value: string; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'RECIPIENT_UNREACHABLE', label: 'Không liên lạc được người nhận', icon: 'call-outline' },
  { value: 'RECIPIENT_RESCHEDULED', label: 'Người nhận hẹn giao lại hôm khác', icon: 'calendar-outline' },
  { value: 'WRONG_ADDRESS', label: 'Sai hoặc không tìm thấy địa chỉ', icon: 'location-outline' },
  { value: 'RECIPIENT_REFUSED', label: 'Người nhận từ chối nhận hàng', icon: 'hand-left-outline' },
  { value: 'OTHER', label: 'Lý do khác', icon: 'ellipsis-horizontal-circle-outline' },
];

/**
 * Tài xế đã tới điểm giao nhưng không giao được (không có người nhận...).
 * Bắt buộc chọn lý do và chụp ảnh hiện trường; server đánh dấu điểm giao
 * FAILED và tự chèn điểm hoàn hàng về chỗ lấy vào cuối tuyến.
 */
export const FailedDeliveryScreen = ({ route, navigation }: any) => {
  const { stop } = route.params as { stop: ManifestStop };
  const [reason, setReason] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInFlight = useRef(false);

  const needsNotes = reason === 'OTHER' && !notes.trim();
  const canSubmit = !!reason && !!imageUri && !needsNotes && !isSubmitting;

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
      // Keep our own copy: the picker's cache file can be purged by Android.
      setImageUri(await persistPickedPhoto(result.assets[0].uri, true));
    }
  };

  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.8 });
    if (!result.canceled && result.assets && result.assets[0]) {
      setImageUri(await persistPickedPhoto(result.assets[0].uri, true));
    }
  };

  const submit = async () => {
    if (!reason || !imageUri || submitInFlight.current) return;
    submitInFlight.current = true;
    setIsSubmitting(true);
    try {
      const record = await useOutboxStore.getState().enqueueFailure(stop, imageUri, reason, notes.trim() || undefined);
      await useOutboxStore.getState().sync();
      const current = useOutboxStore.getState().records.find((item) => item.id === record.id);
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
        setImageUri(null);
        Alert.alert('Cần chọn lại ảnh', e.message);
      } else {
        Alert.alert('Lỗi', e.message || 'Không thể ghi nhận giao không thành công.');
      }
    } finally {
      if (!submitInFlight.current) setIsSubmitting(false);
    }
  };

  const handleSubmit = () => {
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
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Không Giao Được Hàng</Text>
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

        <Text style={styles.sectionLabel}>LÝ DO *</Text>
        <View style={styles.reasonList}>
          {REASONS.map((item) => {
            const selected = reason === item.value;
            return (
              <TouchableOpacity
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
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>ẢNH HIỆN TRƯỜNG *</Text>
        {imageUri ? (
          <View style={styles.previewContainer}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} />
            <TouchableOpacity onPress={() => setImageUri(null)} style={styles.removePhotoButton}>
              <Ionicons name="trash" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.photoActionsRow}>
            <TouchableOpacity activeOpacity={0.85} onPress={handleTakePhoto} style={styles.photoButton}>
              <Ionicons name="camera" size={32} color="#B91C1C" />
              <Text style={styles.photoButtonText}>Chụp Ảnh Mới</Text>
            </TouchableOpacity>
            <TouchableOpacity activeOpacity={0.85} onPress={handlePickPhoto} style={styles.photoButton}>
              <Ionicons name="images" size={32} color="#4B5563" />
              <Text style={styles.photoButtonText}>Chọn Từ Thư Viện</Text>
            </TouchableOpacity>
          </View>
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

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="return-down-back" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>XÁC NHẬN KHÔNG GIAO ĐƯỢC</Text>
            </>
          )}
        </TouchableOpacity>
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
  photoActionsRow: { flexDirection: 'row', gap: 12 },
  photoButton: {
    flex: 1,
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
  previewContainer: { position: 'relative', borderRadius: 16, overflow: 'hidden' },
  previewImage: { width: '100%', height: 220, borderRadius: 16 },
  removePhotoButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    padding: 8,
    borderRadius: 20,
  },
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
