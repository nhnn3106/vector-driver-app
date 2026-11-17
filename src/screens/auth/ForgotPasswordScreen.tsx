import React, { useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { authApi } from '../../api/authApi';
import { confirmPhoneCode, sendPhoneCode, type PhoneConfirmation } from '../../services/firebasePhoneAuth';

type Step = 'request' | 'reset' | 'complete';
const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || error?.message || fallback;
// Tài xế không dùng email (2026-10-17): chỉ khôi phục bằng số điện thoại, Firebase gửi SMS và kiểm mã.
const isPhoneNumber = (value: string) => /^(0|\+84)[35789]\d{8}$/.test(value.replace(/[\s.-]/g, ''));

export const ForgotPasswordScreen = ({ navigation }: any) => {
  const [step, setStep] = useState<Step>('request');
  const [username, setUsername] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const confirmationRef = useRef<PhoneConfirmation | null>(null);
  const isPhone = isPhoneNumber(username);

  const requestCode = async () => {
    if (!isPhone) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đúng số điện thoại đã đăng ký.');
      return;
    }
    setIsLoading(true);
    try {
      confirmationRef.current = await sendPhoneCode(username.trim());
      setStep('reset');
      Alert.alert('Đã gửi mã', 'Mã xác thực đã được gửi tới số điện thoại của bạn qua SMS.');
    } catch (error) {
      Alert.alert('Không thể gửi mã', errorMessage(error, 'Vui lòng thử lại sau.'));
    } finally {
      setIsLoading(false);
    }
  };

  const submitReset = async () => {
    if (!otp) {
      Alert.alert('Thiếu mã xác thực', 'Vui lòng nhập mã xác thực đã nhận.');
      return;
    }
    if (!passwordRule.test(newPassword)) {
      Alert.alert('Mật khẩu chưa đủ mạnh', 'Mật khẩu cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mật khẩu không khớp', 'Vui lòng nhập lại mật khẩu xác nhận.');
      return;
    }
    setIsLoading(true);
    try {
      const firebaseIdToken = await confirmPhoneCode(confirmationRef.current, otp);
      await authApi.resetPassword({ username: username.trim(), firebaseIdToken, newPassword });
      setStep('complete');
    } catch (error) {
      Alert.alert('Không thể đổi mật khẩu', errorMessage(error, 'Mã xác thực không đúng hoặc đã hết hạn.'));
    } finally {
      setIsLoading(false);
    }
  };

  const requestStep = step === 'request';
  const title = requestStep ? 'Khôi phục mật khẩu' : step === 'reset' ? 'Tạo mật khẩu mới' : 'Đổi mật khẩu thành công';
  const subtitle = requestStep
    ? 'Nhập số điện thoại đã đăng ký để nhận mã xác thực qua SMS.'
    : step === 'reset'
      ? 'Nhập mã xác thực và mật khẩu mới cho tài khoản của bạn.'
      : 'Bây giờ bạn có thể đăng nhập bằng mật khẩu mới.';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.logoContainer}><Ionicons name={step === 'complete' ? 'checkmark' : 'key-outline'} size={34} color="#FFFFFF" /></View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <View style={styles.card}>
          {requestStep && <>
            <Label text="Số điện thoại" />
            <Field icon="call-outline" placeholder="Nhập số điện thoại đã đăng ký" value={username} onChangeText={setUsername} autoCapitalize="none" autoComplete="tel" keyboardType="phone-pad" />
            <PrimaryButton label="Gửi mã xác thực" loading={isLoading} onPress={requestCode} />
          </>}
          {step === 'reset' && <>
            <Label text="Mã xác thực" />
            <Field icon="shield-checkmark-outline" placeholder="Nhập mã đã nhận" value={otp} onChangeText={(value: string) => setOtp(value.replace(/\D/g, ''))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} />
            <Label text="Mật khẩu mới" />
            <Field icon="lock-closed-outline" placeholder="Nhập mật khẩu mới" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" />
            <Label text="Xác nhận mật khẩu mới" />
            <Field icon="lock-closed-outline" placeholder="Nhập lại mật khẩu mới" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry autoComplete="new-password" />
            <PrimaryButton label="Đổi mật khẩu" loading={isLoading} onPress={submitReset} />
            <PressableScale onPress={() => setStep('request')} style={styles.secondaryAction}><Text style={styles.secondaryText}>Dùng tài khoản khác</Text></PressableScale>
          </>}
          {step === 'complete' && <PrimaryButton label="Quay lại đăng nhập" loading={false} onPress={() => navigation.replace('Login')} />}
        </View>
        {step !== 'complete' && <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}><Text style={styles.secondaryText}>Quay lại đăng nhập</Text></PressableScale>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const Label = ({ text }: { text: string }) => <Text style={styles.inputLabel}>{text}</Text>;
const Field = ({ icon, ...props }: any) => <View style={styles.inputWrapper}><Ionicons name={icon} size={20} color="#6B7280" style={styles.inputIcon} /><TextInput style={styles.input} {...props} /></View>;
const PrimaryButton = ({ label, loading, onPress }: { label: string; loading: boolean; onPress: () => void }) => <PressableScale activeOpacity={0.85} onPress={onPress} disabled={loading} style={[styles.primaryButton, loading && styles.disabledButton]}>{loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>{label}</Text>}</PressableScale>;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' }, scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 }, header: { alignItems: 'center', marginBottom: 32 },
  logoContainer: { width: 72, height: 72, borderRadius: 20, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center', marginBottom: 16, elevation: 8 },
  title: { fontSize: 26, fontWeight: '900', color: '#0F172A', textAlign: 'center' }, subtitle: { fontSize: 13, color: '#64748B', marginTop: 8, textAlign: 'center', lineHeight: 19 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, elevation: 2, borderWidth: 1, borderColor: '#E2E8F0' }, inputLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6, marginTop: 12 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12 }, inputIcon: { marginRight: 8 }, input: { flex: 1, paddingVertical: 12, fontSize: 14, color: '#0F172A' },
  primaryButton: { backgroundColor: '#2563EB', borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 24, elevation: 4 }, disabledButton: { opacity: 0.7 }, primaryButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
  secondaryAction: { alignItems: 'center', marginTop: 18 }, backButton: { alignItems: 'center', marginTop: 24 }, secondaryText: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
});
