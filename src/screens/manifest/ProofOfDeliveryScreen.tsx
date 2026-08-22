import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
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
import { storageApi } from '../../api/storageApi';
import { ManifestStop } from '../../types';

export const ProofOfDeliveryScreen = ({ route, navigation }: any) => {
  const { stop } = route.params as { stop: ManifestStop };
  const updateStopStatus = useTaskStore((state) => state.updateStopStatus);

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [recipientNote, setRecipientNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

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
    if (!imageUri) {
      Alert.alert('Chưa có ảnh', 'Vui lòng chụp ảnh kiện hàng hoặc chữ ký người nhận.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Upload POD image to storage service
      const uploadedUrl = await storageApi.uploadImage(imageUri, `pod_${stop.orderCode || stop.id}.jpg`);

      // 2. Mark stop as COMPLETED
      await updateStopStatus(
        stop.id,
        'COMPLETED',
        recipientNote || `Đã giao thành công kèm ảnh POD: ${uploadedUrl}`
      );

      Alert.alert('Thành công', 'Đã xác nhận giao hàng thành công!', [
        {
          text: 'Về Trang Chủ',
          onPress: () => navigation.navigate('HomeTabs', { screen: 'Home' }),
        },
      ]);
    } catch (e: any) {
      Alert.alert('Lỗi', e.message || 'Không thể lưu bằng chứng giao hàng.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bằng Chứng Giao Hàng (POD)</Text>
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

        {/* Note / Recipient Input */}
        <Text style={styles.sectionLabel}>GHI CHÚ KHI BÀN GIAO</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Nhập tên người nhận trực tiếp hoặc ghi chú (nếu có)..."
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
              <Text style={styles.submitButtonText}>HOÀN TẤT & XÁC NHẬN GIAO HÀNG</Text>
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
