import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  ActivityIndicator
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuthStore } from '../../store/useAuthStore';
import { persistPickedPhoto } from '../../utils/pickedPhoto';
import { useTaskStore } from '../../store/useTaskStore';
import { incidentApi } from '../../api/incidentApi';
import { storageApi } from '../../api/storageApi';
import { refreshForegroundLocation } from '../../services/locationService';
import { IncidentType, IncidentSeverity } from '../../types';

const INCIDENT_TYPES: { id: IncidentType; label: string; icon: any }[] = [
  { id: 'BREAKDOWN', label: 'Hỏng xe / Sự cố máy', icon: 'construct-outline' },
  { id: 'TRAFFIC_JAM', label: 'Kẹt xe nghiêm trọng', icon: 'car-outline' },
  { id: 'ACCIDENT', label: 'Va chạm / Tai nạn', icon: 'warning-outline' },
  { id: 'WEATHER', label: 'Thời tiết xấu / Ngập lụt', icon: 'rainy-outline' },
];

const SEVERITIES: { id: IncidentSeverity; label: string; color: string }[] = [
  { id: 'LOW', label: 'Nhẹ', color: '#10B981' },
  { id: 'MEDIUM', label: 'Trung Bình', color: '#F59E0B' },
  { id: 'HIGH', label: 'Nghiêm Trọng', color: '#EA580C' },
  { id: 'CRITICAL', label: 'Khẩn Cấp', color: '#DC2626' },
];

export const ReportIncidentScreen = ({ route, navigation }: any) => {
  const { driver, vehicle, refreshDriverStatus } = useAuthStore();
  const { activeManifest } = useTaskStore();

  const [selectedType, setSelectedType] = useState<IncidentType>('BREAKDOWN');
  const [selectedSeverity, setSelectedSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [description, setDescription] = useState<string>('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handlePickPhoto = async () => {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.7,
    });

    if (!result.canceled && result.assets && result.assets[0]) {
      setImageUri(await persistPickedPhoto(result.assets[0].uri));
    }
  };

  const handleSubmit = async () => {
    if (!description) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập mô tả chi tiết sự cố.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Best-effort: nếu không lấy được GPS (mất quyền, trong hầm...) vẫn cho
      // gửi báo cáo bình thường — thiếu toạ độ chỉ làm hệ thống không thể tự
      // điều xe khác tới đúng vị trí sự cố, không nên chặn tài xế báo cáo.
      await refreshForegroundLocation().catch(() => undefined);
      const location = useTaskStore.getState().location;

      // Ảnh chụp hiện trường là URI cục bộ trên máy tài xế — điều phối viên
      // không thể xem được nếu gửi thẳng, phải upload lên storage-service
      // trước để lấy URL thật. Không có ảnh không nên chặn báo cáo, nên chỉ
      // upload thất bại thì báo cho tài xế biết và vẫn cho gửi tiếp không ảnh.
      let evidenceImages = '';
      if (imageUri) {
        try {
          evidenceImages = await storageApi.uploadIncidentEvidence(imageUri);
        } catch (uploadError) {
          console.warn('Could not upload incident evidence photo:', uploadError);
          Alert.alert(
            'Không tải được ảnh lên',
            'Ảnh hiện trường không gửi được, báo cáo sẽ được gửi không kèm ảnh.'
          );
        }
      }

      await incidentApi.reportIncident({
        driverId: driver?.id || 'd-demo',
        vehicleId: vehicle?.id,
        manifestId: activeManifest?.id,
        // currentStop.id is dispatcher-service's manifest-stop id, not
        // fleet-service's own driver_tasks id — the two are never the same
        // record, so sending it here would only ever 404. fleet-service
        // resolves the driver's current task itself when taskId is omitted.
        incidentType: selectedType,
        severity: selectedSeverity,
        description,
        lat: location?.latitude,
        lng: location?.longitude,
        evidenceImages,
      });

      // The backend flips the driver to INCIDENT when it processes the report;
      // pick that up now so the home screen shows the lock right away.
      await refreshDriverStatus();

      Alert.alert(
        'Đã gửi báo cáo',
        'Sự cố đã được ghi nhận. Điều phối viên sẽ liên hệ và hỗ trợ điều phối lại tuyến nếu cần.',
        [{ text: 'Đã hiểu', onPress: () => navigation.goBack() }]
      );
    } catch (e: any) {
      // Trước đây báo "Thành công" ngay cả khi request lỗi, khiến tài xế
      // tưởng đã báo cáo tai nạn thành công trong khi hệ thống chưa nhận
      // được gì — giữ tài xế ở lại màn hình để họ thử gửi lại.
      Alert.alert(
        'Gửi báo cáo thất bại',
        'Không thể gửi báo cáo sự cố lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.'
      );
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
        <Text style={styles.headerTitle}>Báo Cáo Sự Cố</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.label}>1. LOẠI SỰ CỐ *</Text>
        <View style={styles.typeGrid}>
          {INCIDENT_TYPES.map((type) => {
            const isSelected = selectedType === type.id;
            return (
              <TouchableOpacity
                key={type.id}
                onPress={() => setSelectedType(type.id)}
                style={[styles.typeCard, isSelected && styles.typeCardSelected]}
              >
                <Ionicons
                  name={type.icon}
                  size={24}
                  color={isSelected ? '#2563EB' : '#64748B'}
                />
                <Text style={[styles.typeCardText, isSelected && styles.typeCardTextSelected]}>
                  {type.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>2. MỨC ĐỘ ẢNH HƯỞNG</Text>
        <View style={styles.severityRow}>
          {SEVERITIES.map((sev) => {
            const isSelected = selectedSeverity === sev.id;
            return (
              <TouchableOpacity
                key={sev.id}
                onPress={() => setSelectedSeverity(sev.id)}
                style={[
                  styles.severityButton,
                  isSelected && { backgroundColor: sev.color, borderColor: sev.color },
                ]}
              >
                <Text
                  style={[
                    styles.severityText,
                    isSelected ? { color: '#FFFFFF' } : { color: '#475569' },
                  ]}
                >
                  {sev.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>3. MÔ TẢ CHI TIẾT SỰ CỐ *</Text>
        <TextInput
          style={styles.textInput}
          placeholder="Mô tả nguyên nhân, tình trạng xe, vị trí hiện tại..."
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
        />

        <Text style={styles.label}>4. HÌNH ẢNH HIỆN TRƯỜNG (NẾU CÓ)</Text>
        <TouchableOpacity onPress={handlePickPhoto} style={styles.cameraBox}>
          <Ionicons name="camera-outline" size={28} color="#64748B" />
          <Text style={styles.cameraBoxText}>
            {imageUri ? 'Đã đính kèm ảnh (Chạm để chụp lại)' : 'Chụp ảnh sự cố hiện trường'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSubmit}
          disabled={isSubmitting}
          style={styles.submitButton}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="warning" size={20} color="#FFFFFF" />
              <Text style={styles.submitButtonText}>GỬI BÁO CÁO CHO ĐIỀU PHỐI VIÊN</Text>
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
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 8,
  },
  typeCardSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  typeCardText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
  },
  typeCardTextSelected: {
    color: '#1E40AF',
  },
  severityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  severityButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  severityText: {
    fontSize: 11,
    fontWeight: '700',
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 12,
    fontSize: 13,
    color: '#0F172A',
    minHeight: 90,
    textAlignVertical: 'top',
  },
  cameraBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  cameraBoxText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 16,
    gap: 8,
    marginTop: 8,
    shadowColor: '#DC2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
