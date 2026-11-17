import { SafeAreaView } from 'react-native-safe-area-context';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import Constants from 'expo-constants';
import axios from 'axios';
import { NavigationApp, useSettingsStore } from '../../store/useSettingsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { authApi } from '../../api/authApi';
import { getNotificationPermissionStatus } from '../../services/pushNotificationService';
import { API_CONFIG } from '../../constants/config';

// Khớp @Pattern của ChangePasswordRequest bên iam-service, kiểm tra trước để
// báo lỗi tiếng Việt thay vì message validation tiếng Anh từ backend.
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const NAVIGATION_APP_OPTIONS: { value: NavigationApp; label: string; hint: string }[] = [
  { value: 'system', label: 'Mặc định', hint: Platform.OS === 'ios' ? 'Apple Maps' : 'App bản đồ của máy' },
  { value: 'google', label: 'Google Maps', hint: 'Chỉ đường xe máy/ô tô' },
  { value: 'waze', label: 'Waze', hint: 'Cần cài app Waze' },
];

type PermissionState = 'granted' | 'denied' | 'undetermined' | null;

function describeLocationPermission(foreground: PermissionState, background: PermissionState) {
  if (foreground !== 'granted') return { text: 'Chưa cấp', ok: false };
  if (Platform.OS !== 'web' && background !== 'granted') return { text: 'Chỉ khi mở app', ok: false };
  return { text: 'Luôn cho phép', ok: true };
}

function describeNotificationPermission(status: PermissionState) {
  if (status === null) return { text: 'Không hỗ trợ', ok: false };
  if (status === 'granted') return { text: 'Đã bật', ok: true };
  return { text: 'Đã tắt', ok: false };
}

export const SettingsScreen = ({ navigation }: any) => {
  const { notificationSound, vibrateOnRouteChange, navigationApp, updateSettings, resetSettings } =
    useSettingsStore();
  const logout = useAuthStore((state) => state.logout);

  const [locationForeground, setLocationForeground] = React.useState<PermissionState>(null);
  const [locationBackground, setLocationBackground] = React.useState<PermissionState>(null);
  const [notificationPermission, setNotificationPermission] = React.useState<PermissionState>(null);
  const [passwordModalVisible, setPasswordModalVisible] = React.useState(false);

  const loadPermissions = React.useCallback(async () => {
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      setLocationForeground(fg.status as PermissionState);
      if (Platform.OS !== 'web') {
        const bg = await Location.getBackgroundPermissionsAsync();
        setLocationBackground(bg.status as PermissionState);
      }
    } catch (e) {
      console.warn('[Settings] Không đọc được quyền vị trí:', e);
    }
    setNotificationPermission(await getNotificationPermissionStatus());
  }, []);

  // Tài xế thường bấm "Mở cài đặt hệ thống" rồi quay lại app: đọc lại quyền
  // khi app active trở lại để trạng thái hiển thị không bị cũ.
  React.useEffect(() => {
    void loadPermissions();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadPermissions();
    });
    return () => subscription.remove();
  }, [loadPermissions]);

  const openSystemSettings = () => {
    Linking.openSettings().catch(() => {
      Alert.alert('Không mở được', 'Vui lòng vào Cài đặt của điện thoại để cấp quyền cho Vector.');
    });
  };

  const handleResetSettings = () => {
    Alert.alert('Khôi phục mặc định', 'Đưa toàn bộ cài đặt ứng dụng về giá trị ban đầu?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Khôi phục', style: 'destructive', onPress: () => void resetSettings() },
    ]);
  };

  const handlePasswordChanged = async () => {
    setPasswordModalVisible(false);
    Alert.alert('Đổi mật khẩu thành công', 'Vui lòng đăng nhập lại bằng mật khẩu mới.');
    // iam-service đã thu hồi mọi phiên của tài khoản, token hiện tại không
    // còn dùng được nữa.
    await logout();
  };

  const locationStatus = describeLocationPermission(locationForeground, locationBackground);
  const notificationStatus = describeNotificationPermission(notificationPermission);
  const appVersion = Constants.expoConfig?.version ?? '—';

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>Cài đặt</Text>
        <View style={styles.backButton} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {/* Account */}
        <Text style={styles.sectionTitle}>TÀI KHOẢN</Text>
        <View style={styles.card}>
          <PressableScale activeOpacity={0.7} style={styles.row} onPress={() => setPasswordModalVisible(true)}>
            <View style={styles.rowIcon}>
              <Ionicons name="key-outline" size={18} color="#2563EB" />
            </View>
            <Text style={styles.rowLabel}>Đổi mật khẩu</Text>
            <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
          </PressableScale>
        </View>

        {/* Alerts */}
        <Text style={styles.sectionTitle}>THÔNG BÁO & CẢNH BÁO</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="volume-high-outline" size={18} color="#2563EB" />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowLabel}>Âm thanh thông báo</Text>
              <Text style={styles.rowHint}>Phát tiếng khi có thông báo lúc đang mở app</Text>
            </View>
            <Switch
              value={notificationSound}
              onValueChange={(value) => void updateSettings({ notificationSound: value })}
              trackColor={{ true: '#93C5FD', false: '#E2E8F0' }}
              thumbColor={notificationSound ? '#2563EB' : '#F8FAFC'}
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="phone-portrait-outline" size={18} color="#2563EB" />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowLabel}>Rung khi lộ trình thay đổi</Text>
              <Text style={styles.rowHint}>Khi điểm đang đi tới bị đổi do ghép đơn / điều phối lại</Text>
            </View>
            <Switch
              value={vibrateOnRouteChange}
              onValueChange={(value) => void updateSettings({ vibrateOnRouteChange: value })}
              trackColor={{ true: '#93C5FD', false: '#E2E8F0' }}
              thumbColor={vibrateOnRouteChange ? '#2563EB' : '#F8FAFC'}
            />
          </View>
        </View>

        {/* Navigation app */}
        <Text style={styles.sectionTitle}>ỨNG DỤNG CHỈ ĐƯỜNG</Text>
        <View style={styles.card}>
          {NAVIGATION_APP_OPTIONS.map((option, index) => {
            const selected = navigationApp === option.value;
            return (
              <React.Fragment key={option.value}>
                {index > 0 && <View style={styles.divider} />}
                <PressableScale
                  activeOpacity={0.7}
                  style={styles.row}
                  onPress={() => void updateSettings({ navigationApp: option.value })}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? '#2563EB' : '#94A3B8'}
                  />
                  <View style={styles.rowBody}>
                    <Text style={styles.rowLabel}>{option.label}</Text>
                    <Text style={styles.rowHint}>{option.hint}</Text>
                  </View>
                </PressableScale>
              </React.Fragment>
            );
          })}
        </View>

        {/* Permissions */}
        <Text style={styles.sectionTitle}>QUYỀN TRUY CẬP</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="location-outline" size={18} color="#2563EB" />
            </View>
            <Text style={[styles.rowLabel, styles.rowBody]}>Vị trí</Text>
            <Text style={[styles.statusText, locationStatus.ok ? styles.statusOk : styles.statusWarn]}>
              {locationStatus.text}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Ionicons name="notifications-outline" size={18} color="#2563EB" />
            </View>
            <Text style={[styles.rowLabel, styles.rowBody]}>Thông báo</Text>
            <Text style={[styles.statusText, notificationStatus.ok ? styles.statusOk : styles.statusWarn]}>
              {notificationStatus.text}
            </Text>
          </View>
          {(!locationStatus.ok || notificationPermission === 'denied') && (
            <Text style={styles.permissionHint}>
              Cần quyền vị trí "Luôn cho phép" để hệ thống vẫn thấy bạn khi tắt màn hình, và quyền thông báo để không lỡ đơn mới.
            </Text>
          )}
          {Platform.OS !== 'web' && (
            <PressableScale activeOpacity={0.85} style={styles.secondaryButton} onPress={openSystemSettings}>
              <Ionicons name="settings-outline" size={16} color="#2563EB" />
              <Text style={styles.secondaryButtonText}>Mở cài đặt hệ thống</Text>
            </PressableScale>
          )}
        </View>

        {/* About */}
        <Text style={styles.sectionTitle}>THÔNG TIN ỨNG DỤNG</Text>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Phiên bản</Text>
            <Text style={styles.infoValue}>{appVersion} (Vector Driver)</Text>
          </View>
          {__DEV__ && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>API Gateway</Text>
              <Text style={styles.infoValue} numberOfLines={1}>{API_CONFIG.GATEWAY_URL}</Text>
            </View>
          )}
        </View>

        <PressableScale activeOpacity={0.85} style={styles.resetButton} onPress={handleResetSettings}>
          <Text style={styles.resetButtonText}>Khôi phục cài đặt mặc định</Text>
        </PressableScale>
      </ScrollView>

      <ChangePasswordModal
        visible={passwordModalVisible}
        onClose={() => setPasswordModalVisible(false)}
        onChanged={handlePasswordChanged}
      />
    </SafeAreaView>
  );
};

function ChangePasswordModal({
  visible,
  onClose,
  onChanged,
}: {
  visible: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPasswords, setShowPasswords] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!visible) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswords(false);
      setError(null);
    }
  }, [visible]);

  const handleSubmit = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Vui lòng nhập đầy đủ các trường.');
      return;
    }
    if (!PASSWORD_PATTERN.test(newPassword)) {
      setError('Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt (@$!%*?&).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      onChanged();
    } catch (e) {
      const message = axios.isAxiosError(e) ? (e.response?.data as { message?: string } | undefined)?.message : undefined;
      setError(message || 'Không đổi được mật khẩu, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Đổi mật khẩu</Text>
            <PressableScale onPress={onClose} disabled={submitting}>
              <Ionicons name="close" size={22} color="#64748B" />
            </PressableScale>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Mật khẩu hiện tại"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPasswords}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Mật khẩu mới"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPasswords}
            value={newPassword}
            onChangeText={setNewPassword}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Nhập lại mật khẩu mới"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPasswords}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            autoCapitalize="none"
          />
          <PressableScale style={styles.showPasswordRow} onPress={() => setShowPasswords((v) => !v)}>
            <Ionicons name={showPasswords ? 'eye-off-outline' : 'eye-outline'} size={16} color="#64748B" />
            <Text style={styles.showPasswordText}>{showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}</Text>
          </PressableScale>

          {error && <Text style={styles.errorText}>{error}</Text>}
          <Text style={styles.modalNote}>Sau khi đổi, bạn sẽ bị đăng xuất khỏi mọi thiết bị và cần đăng nhập lại.</Text>

          <PressableScale
            activeOpacity={0.85}
            style={[styles.primaryButton, submitting && { opacity: 0.7 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Xác nhận đổi mật khẩu</Text>}
          </PressableScale>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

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
    width: 32,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  container: {
    padding: 16,
    gap: 10,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginTop: 8,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
  },
  rowLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  rowHint: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '800',
  },
  statusOk: {
    color: '#059669',
  },
  statusWarn: {
    color: '#D97706',
  },
  permissionHint: {
    fontSize: 11.5,
    color: '#92400E',
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    lineHeight: 16,
    marginTop: 4,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingVertical: 10,
    marginVertical: 10,
  },
  secondaryButtonText: {
    color: '#2563EB',
    fontSize: 13,
    fontWeight: '800',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  infoValue: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  resetButton: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 6,
  },
  resetButtonText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  showPasswordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  showPasswordText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  errorText: {
    fontSize: 12.5,
    color: '#DC2626',
    fontWeight: '600',
  },
  modalNote: {
    fontSize: 11.5,
    color: '#64748B',
  },
  primaryButton: {
    backgroundColor: '#2563EB',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
