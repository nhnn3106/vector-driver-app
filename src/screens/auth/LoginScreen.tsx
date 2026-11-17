import React, { useState } from 'react';
import axios from 'axios';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/useAuthStore';
import { authApi } from '../../api/authApi';
import { fleetApi } from '../../api/fleetApi';
import { API_CONFIG } from '../../constants/config';
import { DEMO_DRIVER_CREDENTIALS } from '../../constants/demoCredentials';

type LoginErrorNotice = { title: string; message: string };

/** Lỗi do chính màn đăng nhập tạo ra (khác lỗi HTTP), mang sẵn tiêu đề + nội dung. */
class LoginNoticeError extends Error {
  constructor(readonly notice: LoginErrorNotice) {
    super(notice.message);
  }
}

const NOT_A_DRIVER_NOTICE: LoginErrorNotice = {
  title: 'Không phải tài khoản tài xế',
  message:
    'Ứng dụng này chỉ dành cho tài xế. Tài khoản doanh nghiệp vui lòng đăng nhập trên web Vector; muốn chạy xe, hãy đăng ký tài khoản tài xế bằng số điện thoại khác.',
};

const getLoginErrorNotice = (error: unknown): LoginErrorNotice => {
  if (error instanceof LoginNoticeError) {
    return error.notice;
  }
  if (!axios.isAxiosError(error)) {
    return { title: 'Đăng nhập thất bại', message: 'Đã có lỗi không mong muốn. Vui lòng thử lại.' };
  }

  if (!error.response) {
    return {
      title: 'Không có kết nối',
      message: __DEV__
        ? 'Không kết nối được API Gateway. Kiểm tra EXPO_PUBLIC_API_GATEWAY_URL và tunnel ngrok.'
        : 'Không kết nối được máy chủ Vector. Kiểm tra Wi-Fi hoặc dữ liệu di động rồi thử lại.',
    };
  }

  const { status, data } = error.response;
  const code: string | undefined = data?.data?.code;
  const serverMessage: string | undefined = data?.message;

  if (code === 'WRONG_APP') {
    return { ...NOT_A_DRIVER_NOTICE, message: serverMessage || NOT_A_DRIVER_NOTICE.message };
  }
  if (code === 'ACCOUNT_LOCKED') {
    return { title: 'Tài khoản bị khoá', message: serverMessage || 'Tài khoản đã bị quản trị viên khoá. Vui lòng liên hệ hỗ trợ Vector.' };
  }
  if (code === 'ACCOUNT_TEMP_LOCKED' || status === 403) {
    return {
      title: 'Tài khoản tạm khoá',
      message: serverMessage && /[à-ỹ]/i.test(serverMessage)
        ? serverMessage
        : 'Bạn đã nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút hoặc dùng "Quên mật khẩu".',
    };
  }
  if (status === 401) {
    return {
      title: 'Sai thông tin đăng nhập',
      message: 'Số điện thoại hoặc mật khẩu không đúng. Lưu ý: nhập sai 5 lần liên tiếp, tài khoản sẽ bị tạm khoá 15 phút.',
    };
  }
  if (status === 404) {
    return {
      title: 'Chưa có hồ sơ tài xế',
      message: 'Hồ sơ tài xế của bạn đang được đồng bộ sau khi đăng ký. Vui lòng thử lại sau ít phút; nếu vẫn lỗi, liên hệ hỗ trợ Vector.',
    };
  }
  if (status === 429) {
    return { title: 'Thử lại sau', message: 'Bạn thao tác quá nhanh. Vui lòng đợi một lát rồi đăng nhập lại.' };
  }
  if (status >= 500) {
    return {
      title: 'Máy chủ đang bận',
      message: __DEV__
        ? `API Gateway/IAM lỗi (${status}). Kiểm tra Docker và tunnel ngrok.`
        : `Hệ thống Vector đang gặp sự cố (mã ${status}). Vui lòng thử lại sau ít phút.`,
    };
  }
  return { title: 'Đăng nhập thất bại', message: serverMessage || 'Hệ thống chưa thể xử lý đăng nhập. Vui lòng thử lại.' };
};

export const LoginScreen = ({ navigation }: any) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const login = useAuthStore((state) => state.login);

  const handleLogin = async () => {
    if (!API_CONFIG.IS_GATEWAY_CONFIGURED) {
      Alert.alert(
        'Chưa cấu hình API',
        'Bản Preview này chưa có EXPO_PUBLIC_API_GATEWAY_URL. Hãy tạo biến Preview trên EAS rồi build lại ứng dụng.',
      );
      return;
    }

    if (!username.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập số điện thoại và mật khẩu.');
      return;
    }

    setIsLoading(true);
    try {
      // Authenticate with IAM
      const res = await authApi.login({ username: username.trim(), password, requiredRole: 'DRIVER' });
      const token = res.accessToken;

      // Lấy profile driver thực tế
      const currentUser = await authApi.getCurrentUser(token);
      // Dự phòng cho iam-service cũ chưa hiểu requiredRole: vẫn chặn tài khoản không phải tài xế.
      const roles = (currentUser.roles ?? []).map((role) => role.replace(/^ROLE_/, ''));
      if (!roles.includes('DRIVER')) {
        throw new LoginNoticeError(NOT_A_DRIVER_NOTICE);
      }
      const driver = await authApi.getDriverProfile(currentUser.id, token);

      if (!driver) {
        throw new LoginNoticeError({
          title: 'Chưa có hồ sơ tài xế',
          message: 'Không tìm thấy hồ sơ tài xế của tài khoản này. Nếu bạn vừa đăng ký, vui lòng thử lại sau ít phút.',
        });
      }

      // Lấy thông tin xe đang được gán
      let vehicle = null;
      if (driver.currentVehicleId) {
        try {
          vehicle = await fleetApi.getVehicleById(driver.currentVehicleId, token);
        } catch (vErr) {
          console.warn('Không thể lấy thông tin xe:', vErr);
        }
      }

      await login(
        token,
        res.refreshToken,
        res.expiresIn,
        res.refreshTokenExpiresAt,
        driver,
        currentUser.driverProfile?.verifyStatus ?? null,
        vehicle,
      );
    } catch (error: unknown) {
      console.warn('Đăng nhập thất bại:', error);
      const notice = getLoginErrorNotice(error);
      Alert.alert(notice.title, notice.message);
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
          {/* Cùng logo với web doanh nghiệp (vector-admin-web/public/images/logo.svg). */}
          <Image
            source={require('../../../assets/images/vector-logo.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="Vector"
          />
          <Text style={styles.title}>Vector Driver</Text>
          <Text style={styles.subtitle}>Ứng dụng dành cho tài xế</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.inputLabel}>Số điện thoại</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="person-outline" size={20} color="#6B7280" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="Nhập số điện thoại đăng ký"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              keyboardType="phone-pad"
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

          <PressableScale
            onPress={() => navigation.navigate("ForgotPassword")}
            style={styles.forgotPasswordButton}
            accessibilityRole="button"
          >
            <Text style={styles.forgotPasswordText}>Quên mật khẩu?</Text>
          </PressableScale>

          <PressableScale
            activeOpacity={0.85}
            onPress={handleLogin}
            disabled={isLoading}
            style={styles.loginButton}
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginButtonText}>Đăng nhập</Text>
            )}
          </PressableScale>
        </View>

        <View style={styles.demoCard}>
          <View style={styles.demoHeader}>
            <Ionicons name="flask-outline" size={18} color="#0056D2" />
            <Text style={styles.demoTitle}>Tài khoản kiểm thử</Text>
          </View>
          <Text style={styles.demoText}>
            {DEMO_DRIVER_CREDENTIALS.label} · {DEMO_DRIVER_CREDENTIALS.username}
          </Text>
          <Text style={styles.demoText}>Mật khẩu: {DEMO_DRIVER_CREDENTIALS.password}</Text>
          <PressableScale
            style={styles.demoButton}
            onPress={() => {
              setUsername(DEMO_DRIVER_CREDENTIALS.username);
              setPassword(DEMO_DRIVER_CREDENTIALS.password);
            }}>
            <Text style={styles.demoButtonText}>Điền tài khoản mẫu</Text>
          </PressableScale>
        </View>

        <PressableScale style={styles.registerLink} onPress={() => navigation.navigate('Register')}>
          <Text style={styles.registerText}>
            Chưa có tài khoản? <Text style={styles.registerTextStrong}>Đăng ký tài xế</Text>
          </Text>
        </PressableScale>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Hệ thống phân chuyến và gom đơn tự động Vector</Text>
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
  logo: {
    // Tỉ lệ của assets/images/vector-logo.png (480 × 333).
    width: 132,
    height: 92,
    marginBottom: 12,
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
    marginTop: 16,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  forgotPasswordButton: {
    alignSelf: "flex-end",
    marginTop: 10,
  },
  forgotPasswordText: {
    color: "#2563EB",
    fontSize: 12,
    fontWeight: "700",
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
  demoCard: {
    marginTop: 18,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#F4F7FA',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  demoTitle: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  demoText: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 20,
  },
  demoButton: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0056D2',
  },
  demoButtonText: {
    color: '#0056D2',
    fontSize: 13,
    fontWeight: '800',
  },
  registerLink: {
    alignSelf: 'center',
    marginTop: 20,
    padding: 8,
  },
  registerText: {
    color: '#475569',
    fontSize: 13,
  },
  registerTextStrong: {
    color: '#0056D2',
    fontWeight: '800',
  },
});
