import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuthStore } from '../../store/useAuthStore';
import { persistPickedPhoto } from '../../utils/pickedPhoto';
import { useTaskStore } from '../../store/useTaskStore';
import { incidentApi } from '../../api/incidentApi';
import { storageApi } from '../../api/storageApi';
import { refreshForegroundLocation } from '../../services/locationService';
import { notify } from '../../lib/notify';
import type { IncidentType } from '../../types';

const INCIDENT_OPTIONS: { type: IncidentType; label: string; icon: keyof typeof Ionicons.glyphMap; hint: string }[] = [
  { type: 'ACCIDENT', label: 'Va chạm / Tai nạn', icon: 'warning', hint: 'Xe va chạm, có người hoặc hàng hoá bị ảnh hưởng.' },
  { type: 'BREAKDOWN', label: 'Hỏng xe', icon: 'construct', hint: 'Xe chết máy, thủng lốp, hỏng hóc không chạy tiếp được.' },
];

export const ReportIncidentScreen = ({ route, navigation }: any) => {
  const { driver, vehicle, refreshDriverStatus } = useAuthStore();
  const { activeManifest } = useTaskStore();

  const [incidentType, setIncidentType] = useState<IncidentType>('ACCIDENT');
  const [description, setDescription] = useState<string>('');
  const label = incidentType === 'BREAKDOWN' ? 'hỏng xe' : 'tai nạn';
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
      notify('Thiếu thông tin', 'Vui lòng nhập mô tả chi tiết sự cố.');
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

      const created = await incidentApi.reportIncident({
        driverId: driver?.id || 'd-demo',
        vehicleId: vehicle?.id,
        manifestId: activeManifest?.id,
        // currentStop.id is dispatcher-service's manifest-stop id, not
        // fleet-service's own driver_tasks id — the two are never the same
        // record, so sending it here would only ever 404. fleet-service
        // resolves the driver's current task itself when taskId is omitted.
        incidentType,
        description,
        lat: location?.latitude,
        lng: location?.longitude,
        evidenceImages,
      });

      // The backend flips the driver to INCIDENT when it processes the report;
      // pick that up now so the home screen shows the lock right away.
      await refreshDriverStatus();

      // notify thay Alert: bản web không hiện Alert nên trước đây gửi xong không có phản hồi nào.
      notify(
        'Đã gửi báo cáo',
        `Báo cáo ${label} đã được ghi nhận. Các đơn bạn đang chở sẽ được điều phối lại cho tài xế khác — hãy giữ hàng tại chỗ tới khi tài xế mới tới lấy. Điều phối viên sẽ liên hệ hỗ trợ bạn.`,
        [
          // Bản web chỉ chạy nút cuối ("Đã hiểu"); trang chủ vẫn có thẻ liên hệ quản trị viên.
          ...(created?.id
            ? [
                {
                  text: 'Nhắn quản trị viên',
                  onPress: () =>
                    navigation.reset({
                      index: 1,
                      routes: [
                        { name: 'HomeTabs', params: { screen: 'Home' } },
                        { name: 'Chat', params: { incidentId: created.id, incidentCode: `INC-${String(created.id).substring(0, 6)}` } },
                      ],
                    }),
                },
              ]
            : []),
          {
            text: 'Đã hiểu',
            onPress: () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] }),
          },
        ]
      );
    } catch (e: any) {
      // Trước đây báo "Thành công" ngay cả khi request lỗi, khiến tài xế
      // tưởng đã báo cáo tai nạn thành công trong khi hệ thống chưa nhận
      // được gì — giữ tài xế ở lại màn hình để họ thử gửi lại.
      notify(
        'Gửi báo cáo thất bại',
        `Không thể gửi báo cáo ${label} lúc này. Vui lòng kiểm tra kết nối mạng và thử lại.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Báo cáo sự cố</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.noticeBox}>
          <Ionicons name="warning" size={22} color="#DC2626" />
          <Text style={styles.noticeText}>
            Chỉ dùng khi xe không chạy tiếp được (va chạm, tai nạn, hỏng xe). Sau khi gửi, bạn sẽ tạm ngưng nhận chuyến và các đơn đang chở sẽ được chuyển cho tài xế khác.
          </Text>
        </View>

        <Text style={styles.label}>1. Loại sự cố *</Text>
        <View style={styles.typeRow}>
          {INCIDENT_OPTIONS.map((option) => {
            const selected = option.type === incidentType;
            return (
              <PressableScale
                key={option.type}
                activeOpacity={0.85}
                onPress={() => setIncidentType(option.type)}
                style={[styles.typeOption, selected && styles.typeOptionSelected]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Ionicons name={option.icon} size={20} color={selected ? '#DC2626' : '#64748B'} />
                <Text style={[styles.typeOptionText, selected && styles.typeOptionTextSelected]}>{option.label}</Text>
                <Text style={styles.typeOptionHint}>{option.hint}</Text>
              </PressableScale>
            );
          })}
        </View>

        <Text style={styles.label}>2. Mô tả chi tiết *</Text>
        <TextInput
          style={styles.textInput}
          placeholder={incidentType === 'BREAKDOWN'
            ? 'Mô tả hỏng hóc, vị trí xe đang đỗ, tình trạng hàng hoá...'
            : 'Mô tả vụ việc, người/xe bị ảnh hưởng, tình trạng hàng hoá...'}
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
        />

        <Text style={styles.label}>3. Hình ảnh hiện trường (nếu có)</Text>
        <PressableScale onPress={handlePickPhoto} style={styles.cameraBox}>
          <Ionicons name="camera-outline" size={28} color="#64748B" />
          <Text style={styles.cameraBoxText}>
            {imageUri ? 'Đã đính kèm ảnh (Chạm để chụp lại)' : 'Chụp ảnh hiện trường'}
          </Text>
        </PressableScale>

        <PressableScale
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
              <Text style={styles.submitButtonText}>Gửi báo cáo cho điều phối viên</Text>
            </>
          )}
        </PressableScale>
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
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeOption: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  typeOptionSelected: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  typeOptionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  typeOptionTextSelected: {
    color: '#991B1B',
  },
  typeOptionHint: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 15,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '600',
    lineHeight: 18,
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
