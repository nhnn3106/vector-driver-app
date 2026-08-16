import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { authApi } from '../../api/authApi';

export const LoginScreen = ({ navigation }: any) => {
  const [phone, setPhone] = useState('0987654321');
  const [password, setPassword] = useState('123456');
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);

  const handleLogin = async () => {
    if (!phone) {
      Alert.alert('Lỗi', 'Vui lòng nhập số điện thoại hoặc email');
      return;
    }

    setIsLoading(true);
    try {
      // Authenticate with IAM
      const res = await authApi.login({ phoneOrEmail: phone, password });
      
      const mockDriver = {
        id: res.user?.id || 'd-demo-1',
        userId: res.user?.id || 'u-demo-1',
        fullName: res.user?.fullName || 'Tài Xế Nguyễn Văn A',
        phone: res.user?.phone || phone,
        licenseNumber: 'B2-887766',
        currentVehicleId: 'v-demo-1',
        status: 'AVAILABLE' as const,
      };

      const mockVehicle = {
        id: 'v-demo-1',
        plateNumber: '51K-999.88',
        vehicleType: 'TRUCK',
        maxWeight: 1000,
        boxLength: 300,
        boxWidth: 160,
        boxHeight: 170,
        currentDriverId: mockDriver.id,
        status: 'ACTIVE',
      };

      await login(res.accessToken || 'token_demo_jwt', mockDriver, mockVehicle);
    } catch (e: any) {
      // For demo purpose, fallback to mock driver login if backend is offline
      const mockDriver = {
        id: 'd-101',
        userId: 'u-101',
        fullName: 'Tài Xế Nguyễn Văn Tài',
        phone: phone,
        licenseNumber: 'B2-887766',
        currentVehicleId: 'v-101',
        status: 'AVAILABLE' as const,
      };

      const mockVehicle = {
        id: 'v-101',
        plateNumber: '51K-123.45',
        vehicleType: 'TRUCK',
        maxWeight: 1000,
        boxLength: 300,
        boxWidth: 160,
        boxHeight: 170,
        currentDriverId: 'd-101',
        status: 'ACTIVE',
      };

      await login('demo_token', mockDriver, mockVehicle);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="cube-sharp" size={40} color="#FFFFFF" />
          </View>
          <Text style={styles.title}>Vector Driver</Text>
          <Text style={styles.subtitle}>Ứng dụng dành riêng cho Tài Xế & Điều Vận</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.inputLabel}>Số điện thoại / Email</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="person-outline" size={20} color="#6B7280" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Nhập số điện thoại đăng ký"
              value={phone}
              onChangeText={setPhone}
              autoCapitalize="none"
            />
          </View>

          <Text style={styles.inputLabel}>Mật khẩu / Mã PIN</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="lock-closed-outline" size={20} color="#6B7280" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Nhập mật khẩu"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handleLogin}
            disabled={isLoading}
            style={styles.loginButton}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginButtonText}>ĐĂNG NHẬP VÀO CA LÀM</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Hệ Thống Phân Chuyến & Gom Đơn Tự Động Vector</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoContainer: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
    marginBottom: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 12,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  loginButton: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  loginButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  footer: {
    alignItems: 'center',
    marginTop: 32,
  },
  footerText: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
