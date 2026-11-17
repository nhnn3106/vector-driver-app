import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';

interface PhoneVerificationBannerProps {
  onPress: () => void;
}

export function PhoneVerificationBanner({ onPress }: PhoneVerificationBannerProps) {
  return (
    <PressableScale style={styles.banner} activeOpacity={0.85} onPress={onPress}>
      <Ionicons name="shield-outline" size={18} color="#B45309" />
      <View style={styles.textGroup}>
        <Text style={styles.title}>Số điện thoại chưa được xác minh</Text>
        <Text style={styles.hint}>Xác minh bằng mã OTP để bảo vệ tài khoản của bạn.</Text>
      </View>
      <Text style={styles.action}>Xác minh</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  textGroup: {
    flex: 1,
  },
  title: {
    color: '#92400E',
    fontSize: 13,
    fontWeight: '800',
  },
  hint: {
    marginTop: 2,
    color: '#B45309',
    fontSize: 11.5,
  },
  action: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '800',
  },
});
