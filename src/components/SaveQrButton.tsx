import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { saveQrImageToLibrary } from '../utils/saveQrImage';

/** Nút "Lưu mã QR vào máy" đặt ngay dưới ảnh QR. */
export const SaveQrButton = ({ qrImageUrl, name }: { qrImageUrl?: string | null; name: string }) => {
  const [isSaving, setIsSaving] = useState(false);
  if (!qrImageUrl) return null;

  const handlePress = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      await saveQrImageToLibrary(qrImageUrl, name);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PressableScale activeOpacity={0.85} onPress={handlePress} disabled={isSaving} style={styles.button}>
      {isSaving ? (
        <ActivityIndicator size="small" color="#2563EB" />
      ) : (
        <Ionicons name="download-outline" size={16} color="#2563EB" />
      )}
      <Text style={styles.text}>{isSaving ? 'Đang lưu...' : 'Lưu mã QR vào máy'}</Text>
    </PressableScale>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    alignSelf: 'center',
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
});
