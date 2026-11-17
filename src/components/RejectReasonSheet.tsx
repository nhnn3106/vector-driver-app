import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import {
  REJECTION_NOTE_MAX_LENGTH,
  REJECTION_REASON_CODES,
  REJECTION_REASON_LABELS,
  validateRejectionReason,
  type RejectionReasonCode,
  type RejectionReasonInput,
} from '../types/rejectionReason';

type Props = {
  isSubmitting: boolean;
  /** Lỗi 400 từ backend: hiện tại chỗ, không đóng hộp thoại offer. */
  serverError: string | null;
  onSubmit: (reason: RejectionReasonInput) => void;
  onCancel: () => void;
};

/** Hiện trong hộp thoại offer; đồng hồ đếm ngược của offer vẫn chạy bên ngoài. */
export function RejectReasonSheet({ isSubmitting, serverError, onSubmit, onCancel }: Props) {
  const [reasonCode, setReasonCode] = useState<RejectionReasonCode | null>(null);
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = () => {
    if (!reasonCode) {
      setLocalError('Vui lòng chọn một lý do.');
      return;
    }
    const result = validateRejectionReason(reasonCode, note);
    if (!result.ok) {
      setLocalError(result.message);
      return;
    }
    setLocalError(null);
    onSubmit(result.value);
  };

  const error = localError ?? serverError;
  return (
    <View>
      <Text style={styles.title}>Lý do từ chối</Text>
      <ScrollView style={styles.list}>
        {REJECTION_REASON_CODES.filter((code) => code !== 'UNSPECIFIED').map((code) => (
          <PressableScale
            key={code}
            style={[styles.option, reasonCode === code && styles.optionSelected]}
            onPress={() => {
              setReasonCode(code);
              setLocalError(null);
            }}
            disabled={isSubmitting}
          >
            <Text style={[styles.optionText, reasonCode === code && styles.optionTextSelected]}>
              {REJECTION_REASON_LABELS[code]}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
      <TextInput
        style={styles.input}
        placeholder={reasonCode === 'OTHER' ? 'Ghi rõ lý do (bắt buộc)' : 'Ghi chú thêm (không bắt buộc)'}
        value={note}
        onChangeText={setNote}
        maxLength={REJECTION_NOTE_MAX_LENGTH}
        multiline
        editable={!isSubmitting}
      />
      <Text style={styles.counter}>
        {note.trim().length}/{REJECTION_NOTE_MAX_LENGTH}
      </Text>
      {error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.row}>
        <PressableScale style={[styles.button, styles.back]} onPress={onCancel} disabled={isSubmitting}>
          <Text style={styles.backText}>Quay lại</Text>
        </PressableScale>
        <PressableScale style={[styles.button, styles.send]} onPress={submit} disabled={isSubmitting}>
          {isSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.sendText}>Gửi từ chối</Text>}
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: 'bold', color: '#0F172A', marginBottom: 12, textAlign: 'center' },
  list: { maxHeight: 260 },
  option: { padding: 12, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', marginBottom: 8 },
  optionSelected: { borderColor: '#0056D2', backgroundColor: '#EFF6FF' },
  optionText: { fontSize: 15, color: '#334155' },
  optionTextSelected: { color: '#0056D2', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 10,
    minHeight: 64,
    textAlignVertical: 'top',
    marginTop: 4,
    color: '#0F172A',
  },
  counter: { fontSize: 12, color: '#64748B', textAlign: 'right', marginTop: 4 },
  error: { color: '#DC2626', marginTop: 6 },
  row: { flexDirection: 'row', marginTop: 16 },
  button: { flex: 1, padding: 14, borderRadius: 8, alignItems: 'center', marginHorizontal: 6 },
  back: { backgroundColor: '#E2E8F0' },
  backText: { color: '#334155', fontWeight: 'bold', fontSize: 16 },
  send: { backgroundColor: '#DC2626' },
  sendText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
