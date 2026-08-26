import React, { useState } from 'react';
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
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { authApi } from '../../api/authApi';
import { API_CONFIG } from '../../constants/config';

interface RegisterNavigation {
  goBack: () => void;
}

interface RegisterScreenProps {
  navigation: RegisterNavigation;
}

const getRegistrationErrorMessage = (error: unknown) => {
  if (!axios.isAxiosError(error)) {
    return 'Không thể tạo hồ sơ lúc này. Vui lòng thử lại.';
  }

  if (!error.response) {
    return 'Không kết nối được API Gateway. Kiểm tra cấu hình bản Preview và thử lại.';
  }

  return error.response.data?.message || 'Không thể tạo hồ sơ tài xế.';
};

export const RegisterScreen = ({ navigation }: RegisterScreenProps) => {
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseClass, setLicenseClass] = useState('B2');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRegister = async () => {
    if (!API_CONFIG.IS_GATEWAY_CONFIGURED) {
      Alert.alert(
        'Chưa cấu hình API',
        'Bản Preview này chưa có EXPO_PUBLIC_API_GATEWAY_URL. Hãy build lại ứng dụng sau khi cấu hình EAS Preview.',
      );
      return;
    }

    if (!fullName.trim() || !phoneNumber.trim() || !nationalId.trim() || !licenseNumber.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền họ tên, số điện thoại, CCCD, GPLX và mật khẩu.');
      return;
    }

    if (password.length < 8) {
      Alert.alert('Mật khẩu chưa đủ mạnh', 'Mật khẩu cần có ít nhất 8 ký tự.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Mật khẩu không khớp', 'Vui lòng xác nhận lại mật khẩu.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.registerDriver({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim() || undefined,
        password,
        nationalId: nationalId.trim(),
        licenseNumber: licenseNumber.trim(),
        licenseClass: licenseClass.trim() || undefined,
      });

      Alert.alert(
        'Đăng ký thành công',
        'Hồ sơ tài xế đã được tạo và đang chờ xác minh. Bạn có thể đăng nhập sau vài giây khi hệ thống hoàn tất đồng bộ.',
        [{ text: 'Đến đăng nhập', onPress: navigation.goBack }],
      );
    } catch (error: unknown) {
      Alert.alert('Đăng ký chưa thành công', getRegistrationErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={styles.backButton} onPress={navigation.goBack} disabled={isSubmitting}>
          <Ionicons name="arrow-back" size={20} color="#0056D2" />
          <Text style={styles.backText}>Đăng nhập</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <View style={styles.iconCircle}>
            <Ionicons name="person-add-outline" size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.title}>Đăng ký tài xế</Text>
          <Text style={styles.subtitle}>
            Tạo hồ sơ để nhận chuyến. Hồ sơ mới sẽ được xác minh trước khi hoạt động.
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Thông tin cá nhân</Text>
          <Field
            icon="person-outline"
            label="Họ và tên"
            placeholder="Nguyễn Văn A"
            value={fullName}
            onChangeText={setFullName}
          />
          <Field
            icon="call-outline"
            label="Số điện thoại"
            placeholder="09xxxxxxxx"
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
          />
          <Field
            icon="mail-outline"
            label="Email (không bắt buộc)"
            placeholder="tai-xe@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.sectionTitle}>Thông tin giấy tờ</Text>
          <Field
            icon="card-outline"
            label="Số CCCD"
            placeholder="Nhập số CCCD"
            value={nationalId}
            onChangeText={setNationalId}
            keyboardType="numeric"
          />
          <Field
            icon="car-outline"
            label="Số giấy phép lái xe"
            placeholder="Nhập số GPLX"
            value={licenseNumber}
            onChangeText={setLicenseNumber}
            autoCapitalize="characters"
          />
          <Field
            icon="document-text-outline"
            label="Hạng giấy phép"
            placeholder="B2"
            value={licenseClass}
            onChangeText={setLicenseClass}
            autoCapitalize="characters"
          />

          <Text style={styles.sectionTitle}>Bảo mật tài khoản</Text>
          <Field
            icon="lock-closed-outline"
            label="Mật khẩu"
            placeholder="Ít nhất 8 ký tự"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Field
            icon="shield-checkmark-outline"
            label="Xác nhận mật khẩu"
            placeholder="Nhập lại mật khẩu"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
          />

          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={18} color="#0056D2" />
            <Text style={styles.noticeText}>
              Bạn sẽ cần bổ sung ảnh giấy tờ trong bước xác minh hồ sơ.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
            onPress={handleRegister}
            disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>TẠO HỒ SƠ TÀI XẾ</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

interface FieldProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  secureTextEntry?: boolean;
}

const Field = ({
  icon,
  label,
  placeholder,
  value,
  onChangeText,
  autoCapitalize = 'words',
  keyboardType = 'default',
  secureTextEntry = false,
}: FieldProps) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.inputWrapper}>
      <Ionicons name={icon} size={19} color="#64748B" style={styles.inputIcon} />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        value={value}
        onChangeText={onChangeText}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
      />
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F7FA',
  },
  scroll: {
    padding: 24,
    paddingBottom: 40,
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingRight: 12,
  },
  backText: {
    color: '#0056D2',
    fontSize: 14,
    fontWeight: '800',
  },
  header: {
    marginTop: 18,
    marginBottom: 24,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0056D2',
    marginBottom: 16,
  },
  title: {
    color: '#0F172A',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  subtitle: {
    marginTop: 8,
    color: '#475569',
    fontSize: 14,
    lineHeight: 21,
  },
  form: {
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  sectionTitle: {
    marginTop: 16,
    marginBottom: 10,
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '900',
  },
  field: {
    marginBottom: 14,
  },
  label: {
    marginBottom: 6,
    color: '#475569',
    fontSize: 12,
    fontWeight: '800',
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
    fontSize: 14,
  },
  notice: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
  },
  noticeText: {
    flex: 1,
    color: '#475569',
    fontSize: 12,
    lineHeight: 18,
  },
  submitButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    marginTop: 20,
    borderRadius: 14,
    backgroundColor: '#0056D2',
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
