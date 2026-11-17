import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { authApi } from '../../api/authApi';
import { usePhoneVerificationStatus } from '../../hooks/usePhoneVerificationStatus';
import { confirmPhoneCode, PhoneAuthError, sendPhoneCode, type PhoneConfirmation } from '../../services/firebasePhoneAuth';

// Chờ giữa 2 lần gửi lại mã SMS (Firebase cũng tự chặn khi gửi dồn dập).
const OTP_RESEND_COOLDOWN_SECONDS = 60;

const getApiErrorMessage = (error: unknown, fallback: string) =>
  (axios.isAxiosError(error) && error.response?.data?.message)
  || (error instanceof PhoneAuthError && error.message)
  || fallback;

/**
 * Xác minh SĐT cho tài xế đã có tài khoản nhưng is_phone_verified = false
 * (đăng ký trước khi luồng đăng ký bắt buộc OTP).
 */
export const PhoneVerificationScreen = ({ navigation }: any) => {
  const { phoneNumber, phoneVerified } = usePhoneVerificationStatus();
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const confirmationRef = useRef<PhoneConfirmation | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const sendCode = async () => {
    setIsSubmitting(true);
    try {
      if (!phoneNumber) {
        throw new PhoneAuthError('Tài khoản chưa có số điện thoại.');
      }
      confirmationRef.current = await sendPhoneCode(phoneNumber);
      setOtp('');
      setCodeSent(true);
      setResendIn(OTP_RESEND_COOLDOWN_SECONDS);
    } catch (error: unknown) {
      Alert.alert('Không gửi được mã', getApiErrorMessage(error, 'Vui lòng thử lại sau.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmCode = async () => {
    if (!/^\d{6}$/.test(otp)) {
      Alert.alert('Mã chưa đúng', 'Mã xác thực gồm 6 chữ số.');
      return;
    }
    setIsSubmitting(true);
    try {
      const firebaseIdToken = await confirmPhoneCode(confirmationRef.current, otp);
      await authApi.confirmPhoneVerification(firebaseIdToken);
      // Quay lại ngay (không đợi bấm OK) để màn trước tải lại trạng thái khi focus.
      navigation.goBack();
      Alert.alert('Đã xác minh', 'Số điện thoại của bạn đã được xác minh.');
    } catch (error: unknown) {
      Alert.alert('Xác minh thất bại', getApiErrorMessage(error, 'Mã xác thực không đúng hoặc đã hết hạn.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderBody = () => {
    if (phoneVerified === null) {
      return <ActivityIndicator color="#2563EB" style={styles.loader} />;
    }

    if (phoneVerified) {
      return (
        <View style={styles.card}>
          <View style={styles.verifiedRow}>
            <Ionicons name="checkmark-circle" size={22} color="#059669" />
            <Text style={styles.verifiedText}>Số điện thoại {phoneNumber} đã được xác minh.</Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.card}>
        <Text style={styles.label}>Số điện thoại</Text>
        <Text style={styles.phone}>{phoneNumber || '—'}</Text>
        <Text style={styles.hint}>
          {codeSent
            ? `Nhập mã 6 chữ số vừa được gửi tới ${phoneNumber}.`
            : 'Chúng tôi sẽ gửi mã xác thực qua SMS tới số này.'}
        </Text>

        {codeSent && (
          <>
            <View style={styles.inputWrapper}>
              <Ionicons name="keypad-outline" size={19} color="#64748B" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Nhập mã 6 chữ số"
                placeholderTextColor="#94A3B8"
                value={otp}
                onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))}
                keyboardType="numeric"
                autoFocus
              />
            </View>
            <PressableScale
              style={styles.resendButton}
              onPress={sendCode}
              disabled={isSubmitting || resendIn > 0}>
              <Text style={[styles.resendText, (isSubmitting || resendIn > 0) && styles.resendTextDisabled]}>
                {resendIn > 0 ? `Gửi lại mã (${resendIn}s)` : 'Gửi lại mã'}
              </Text>
            </PressableScale>
          </>
        )}

        <PressableScale
          style={[styles.primaryButton, isSubmitting && styles.primaryButtonDisabled]}
          onPress={codeSent ? confirmCode : sendCode}
          disabled={isSubmitting}>
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryButtonText}>{codeSent ? 'Xác nhận mã' : 'Gửi mã xác thực'}</Text>
          )}
        </PressableScale>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Xác minh số điện thoại</Text>
        <View style={styles.backButton} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {renderBody()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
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
    width: 32,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  container: {
    padding: 16,
  },
  loader: {
    marginTop: 32,
  },
  card: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  label: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  phone: {
    marginTop: 4,
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '900',
  },
  hint: {
    marginTop: 8,
    marginBottom: 16,
    color: '#475569',
    fontSize: 13,
    lineHeight: 19,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#F4F7FA',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    color: '#0F172A',
    fontSize: 16,
    letterSpacing: 2,
  },
  resendButton: {
    alignSelf: 'flex-end',
    paddingVertical: 10,
  },
  resendText: {
    color: '#2563EB',
    fontSize: 12.5,
    fontWeight: '800',
  },
  resendTextDisabled: {
    color: '#94A3B8',
  },
  primaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    marginTop: 8,
    borderRadius: 14,
    backgroundColor: '#2563EB',
  },
  primaryButtonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  verifiedText: {
    flex: 1,
    color: '#065F46',
    fontSize: 14,
    fontWeight: '700',
  },
});
