import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTaskStore } from '../../store/useTaskStore';
import { useAuthStore } from '../../store/useAuthStore';
import { storageApi } from '../../api/storageApi';
import { walletApi } from '../../api/walletApi';
import { ManifestStop } from '../../types';

export const ProofOfDeliveryScreen = ({ route, navigation }: any) => {
  const { stop } = route.params as { stop: ManifestStop };
  const updateStopStatus = useTaskStore((state) => state.updateStopStatus);
  const driver = useAuthStore((state) => state.driver);
  const isPickup = stop.stopType === 'PICKUP';
  const isReturn = stop.stopType === 'RETURN';
  const isCodEligible = !isPickup && !isReturn;

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [recipientNote, setRecipientNote] = useState<string>('');
  const [codAmountInput, setCodAmountInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submitInFlight = useRef(false);

  // Take photo with camera
  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền mở máy ảnh để chụp ảnh giao hàng.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setImageUri(result.assets[0].uri);
    }
  };

  // Pick photo from gallery
  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setImageUri(result.assets[0].uri);
    }
  };

  const handleSubmitPOD = async () => {
    if (isSubmitting || submitInFlight.current) return;

    if (!imageUri) {
      Alert.alert('Chưa có ảnh', 'Vui lòng chụp ảnh kiện hàng hoặc chữ ký người nhận.');
      return;
    }

    submitInFlight.current = true;
    setIsSubmitting(true);
    try {
      // 1. Upload evidence image to storage service
      const uploadedUrl = await storageApi.uploadImage(imageUri, `evidence_${stop.orderCode || stop.id}.jpg`, stop.stopType);

      // 2. Evidence confirms physical handover. The backend maps COMPLETED to
      // IN_TRANSIT for pickup and DELIVERED for delivery.
      await updateStopStatus(
        stop.id,
        'COMPLETED',
        {
          evidenceImageUrl: uploadedUrl,
          notes: recipientNote || (isPickup
            ? 'Pickup evidence captured.'
            : isReturn
              ? 'Return-to-pickup evidence captured.'
              : 'Delivery evidence captured.'),
        },
      );

      // 3. Delivery is already confirmed above; recording the cash collected
      // is a separate, best-effort step so a wallet hiccup never blocks the
      // driver from closing out a stop they've physically completed.
      let codWarning: string | null = null;
      const codAmount = Number(codAmountInput.replace(',', '.'));
      if (isCodEligible && codAmountInput.trim() !== '' && Number.isFinite(codAmount) && codAmount > 0) {
        if (!driver?.id) {
          codWarning = 'Không xác định được tài xế nên chưa ghi nhận được tiền COD. Vui lòng báo admin.';
        } else {
          try {
            await walletApi.recordCodCollection({
              driverId: driver.id,
              orderId: stop.orderId,
              orderCode: stop.orderCode || undefined,
              amount: codAmount,
            });
          } catch (codError: any) {
            codWarning = `Đã xác nhận giao hàng nhưng CHƯA ghi nhận được ${codAmount.toLocaleString('vi-VN')}đ tiền COD (${codError.message || 'lỗi không xác định'}). Vui lòng báo admin để đối soát thủ công.`;
          }
        }
      }

      Alert.alert('Thành công', codWarning || (isPickup ? 'Đã xác nhận lấy hàng thành công!' : 'Đã xác nhận giao hàng thành công!'), [
        {
          text: isPickup ? 'Bắt đầu Lộ Trình' : 'Về Trang Chủ',
          onPress: () => {
            if (isPickup) {
              // Return to the existing route instead of stacking another map
              // and location-tracking screen after every pickup.
              navigation.goBack();
            } else {
              navigation.reset({
                index: 0,
                routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }],
              });
            }
          },
        },
      ], { cancelable: false });
    } catch (e: any) {
      submitInFlight.current = false;
      Alert.alert('Lỗi', e.message || 'Không thể lưu bằng chứng.');
    } finally {
      // Keep the action locked after success until the dialog navigates away.
      if (!submitInFlight.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isPickup ? 'Bằng Chứng Lấy Hàng' : isReturn ? 'Bằng Chứng Hoàn Hàng' : 'Bằng Chứng Giao Hàng (POD)'}</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.infoBanner}>
          <Text style={styles.infoTitle}>Mã vận đơn: {stop.orderCode || stop.orderId}</Text>
          <Text style={styles.infoAddress}>{stop.address}</Text>
        </View>

        {/* Photo Upload Area */}
        <Text style={styles.sectionLabel}>ẢNH CHỤP KIỆN HÀNG / NGƯỜI NHẬN *</Text>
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
              <Ionicons name="camera" size={32} color="#2563EB" />
              <Text style={styles.photoButtonText}>Chụp Ảnh Mới</Text>
            </TouchableOpacity>

            <TouchableOpacity activeOpacity={0.85} onPress={handlePickPhoto} style={styles.photoButton}>
              <Ionicons name="images" size={32} color="#4B5563" />
              <Text style={styles.photoButtonText}>Chọn Từ Thư Viện</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* COD Collection Input */}
        {isCodEligible && (
          <>
            <Text style={styles.sectionLabel}>SỐ TIỀN COD ĐÃ THU (NẾU CÓ)</Text>
            <TextInput
              style={styles.textInput}
              placeholder="Nhập số tiền mặt đã thu của khách, để trống nếu không thu tiền..."
              value={codAmountInput}
              onChangeText={setCodAmountInput}
              keyboardType="numeric"
            />
          </>
        )}

        {/* Note / Recipient Input */}
        <Text style={styles.sectionLabel}>GHI CHÚ (NẾU CÓ)</Text>
        <TextInput
          style={styles.textInput}
          placeholder={isPickup ? "Ghi chú tình trạng hàng hoá khi lấy..." : "Nhập tên người nhận trực tiếp hoặc ghi chú (nếu có)..."}
          value={recipientNote}
          onChangeText={setRecipientNote}
          multiline
          numberOfLines={3}
        />

        {/* Submit Button */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSubmitPOD}
          disabled={isSubmitting || !imageUri}
          style={[styles.submitButton, (!imageUri || isSubmitting) && styles.submitButtonDisabled]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>{isPickup ? 'HOÀN TẤT & XÁC NHẬN LẤY HÀNG' : 'HOÀN TẤT & XÁC NHẬN GIAO HÀNG'}</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  container: {
    padding: 16,
    gap: 16,
  },
  infoBanner: {
    backgroundColor: '#EFF6FF',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  infoTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E40AF',
  },
  infoAddress: {
    fontSize: 12,
    color: '#3B82F6',
    marginTop: 3,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },
  photoActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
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
  photoButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  previewContainer: {
    position: 'relative',
    height: 220,
    borderRadius: 16,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  removePhotoButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
    padding: 8,
    borderRadius: 20,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 16,
    gap: 8,
    marginTop: 10,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  submitButtonDisabled: {
    backgroundColor: '#9CA3AF',
    shadowOpacity: 0,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
