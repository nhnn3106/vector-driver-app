import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { ArrivalExceptionReason } from '../../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: ArrivalExceptionReason | string, note: string) => Promise<void>;
  isLoading: boolean;
}

const REASONS = [
  { label: 'Vị trí ghim không chính xác', value: 'PIN_LOCATION_INACCURATE' },
  { label: 'Khu vực hạn chế ra vào', value: 'ACCESS_RESTRICTED' },
  { label: 'Tòa nhà/Khu phức hợp lớn', value: 'LARGE_BUILDING_OR_COMPLEX' },
  { label: 'Điểm dừng an toàn', value: 'SAFE_STOPPING_POINT' },
  { label: 'Trôi GPS', value: 'GPS_DRIFT' },
  { label: 'Đường bị cấm/chặn', value: 'ROAD_ACCESS_BLOCKED' },
  { label: 'Khác', value: 'OTHER' },
];

export const ArrivalExceptionModal: React.FC<Props> = ({ visible, onClose, onSubmit, isLoading }) => {
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [note, setNote] = useState<string>('');

  const handleSubmit = () => {
    if (!selectedReason) return;
    onSubmit(selectedReason, note);
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.title}>Yêu cầu ngoại lệ vị trí</Text>

          <Text style={styles.label}>Lý do</Text>
          {REASONS.map((r) => (
            <TouchableOpacity
              key={r.value}
              style={[styles.reasonOption, selectedReason === r.value && styles.reasonOptionSelected]}
              onPress={() => setSelectedReason(r.value)}
            >
              <Text style={selectedReason === r.value ? styles.reasonTextSelected : styles.reasonText}>
                {r.label}
              </Text>
            </TouchableOpacity>
          ))}

          <Text style={styles.label}>Ghi chú (Tùy chọn)</Text>
          <TextInput
            style={styles.input}
            value={note}
            onChangeText={setNote}
            placeholder="Nhập ghi chú chi tiết..."
            multiline
          />

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose} disabled={isLoading}>
              <Text style={styles.cancelText}>Hủy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submitButton, (!selectedReason || isLoading) && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={!selectedReason || isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitText}>Gửi yêu cầu</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    color: '#0F172A',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
    color: '#334155',
  },
  reasonOption: {
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    marginBottom: 8,
  },
  reasonOptionSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  reasonText: {
    color: '#334155',
  },
  reasonTextSelected: {
    color: '#1D4ED8',
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
    height: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  cancelText: {
    color: '#475569',
    fontWeight: '600',
  },
  submitButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
  },
  submitButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  submitText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
