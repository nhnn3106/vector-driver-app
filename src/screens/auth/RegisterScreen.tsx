import React, { useState } from 'react';
import axios from 'axios';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import * as ImagePicker from 'expo-image-picker';

import { authApi } from '../../api/authApi';
import { documentApi, DriverLicenseFields, VehicleRegistrationFields } from '../../api/documentApi';
import { storageApi } from '../../api/storageApi';
import { useAuthStore } from '../../store/useAuthStore';
import { Driver } from '../../types';
import { API_CONFIG } from '../../constants/config';

interface RegisterNavigation {
  goBack: () => void;
  reset: (state: { index: number; routes: { name: string; params?: object }[] }) => void;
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

const parseOptionalNumber = (value: string): number | undefined => {
  if (value.trim() === '') return undefined;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
};

export const RegisterScreen = ({ navigation }: RegisterScreenProps) => {
  const login = useAuthStore((state) => state.login);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseClass, setLicenseClass] = useState('B2');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [licensePhotoUri, setLicensePhotoUri] = useState<string | null>(null);
  const [isScanningLicense, setIsScanningLicense] = useState(false);

  const [vehiclePhotoUri, setVehiclePhotoUri] = useState<string | null>(null);
  const [isScanningVehicle, setIsScanningVehicle] = useState(false);
  const [vehiclePlateNumber, setVehiclePlateNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleBrand, setVehicleBrand] = useState('');
  const [vehicleMaxWeightKg, setVehicleMaxWeightKg] = useState('');
  const [vehicleBoxLengthCm, setVehicleBoxLengthCm] = useState('');
  const [vehicleBoxWidthCm, setVehicleBoxWidthCm] = useState('');
  const [vehicleBoxHeightCm, setVehicleBoxHeightCm] = useState('');
  const [vehicleInspectionExpiryDate, setVehicleInspectionExpiryDate] = useState('');

  const scanDocumentPhoto = async (
    documentType: 'DRIVER_LICENSE' | 'VEHICLE_REGISTRATION',
    setPhotoUri: (uri: string) => void,
    setScanning: (value: boolean) => void,
    applyFields: (fields: DriverLicenseFields | VehicleRegistrationFields) => void,
  ) => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền mở máy ảnh để chụp giấy tờ.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    });
    if (result.canceled || !result.assets || !result.assets[0]) {
      return;
    }

    const uri = result.assets[0].uri;
    setPhotoUri(uri);
    setScanning(true);
    try {
      const fields = await documentApi.scanDocument(documentType, uri);
      applyFields(fields);
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.message || 'Không đọc được thông tin từ ảnh.'
        : 'Không đọc được thông tin từ ảnh.';
      Alert.alert(
        'Không tự điền được',
        `${message} Bạn vẫn có thể tự nhập thông tin bên dưới.`,
      );
    } finally {
      setScanning(false);
    }
  };

  const handleScanLicense = () =>
    scanDocumentPhoto('DRIVER_LICENSE', setLicensePhotoUri, setIsScanningLicense, (fields) => {
      const license = fields as DriverLicenseFields;
      if (license.fullName) setFullName(license.fullName);
      if (license.licenseNumber) setLicenseNumber(license.licenseNumber);
      if (license.licenseClass) setLicenseClass(license.licenseClass);
    });

  const handleScanVehicle = () =>
    scanDocumentPhoto('VEHICLE_REGISTRATION', setVehiclePhotoUri, setIsScanningVehicle, (fields) => {
      const vehicle = fields as VehicleRegistrationFields;
      if (vehicle.plateNumber) setVehiclePlateNumber(vehicle.plateNumber);
      if (vehicle.vehicleType) setVehicleType(vehicle.vehicleType);
      if (vehicle.brand) setVehicleBrand(vehicle.brand);
      if (vehicle.maxWeightKg) setVehicleMaxWeightKg(String(vehicle.maxWeightKg));
      if (vehicle.boxLengthCm) setVehicleBoxLengthCm(String(vehicle.boxLengthCm));
      if (vehicle.boxWidthCm) setVehicleBoxWidthCm(String(vehicle.boxWidthCm));
      if (vehicle.boxHeightCm) setVehicleBoxHeightCm(String(vehicle.boxHeightCm));
      if (vehicle.inspectionExpiryDate) setVehicleInspectionExpiryDate(vehicle.inspectionExpiryDate);
    });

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
      const auth = await authApi.registerDriver({
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim(),
        email: email.trim() || undefined,
        password,
        nationalId: nationalId.trim(),
        licenseNumber: licenseNumber.trim(),
        licenseClass: licenseClass.trim() || undefined,
      });

      // The Fleet driver projection is created asynchronously off the back
      // of this registration (RabbitMQ), so it may not exist yet the instant
      // registerDriver returns. Give it a few seconds before giving up.
      const currentUser = await authApi.getCurrentUser(auth.accessToken);
      let driverProfile: Driver | null = null;
      for (let attempt = 0; attempt < 5 && !driverProfile; attempt++) {
        try {
          driverProfile = await authApi.getDriverProfile(currentUser.id, auth.accessToken);
        } catch {
          if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      if (!driverProfile) {
        Alert.alert(
          'Đăng ký thành công',
          'Hồ sơ tài xế đã được tạo và đang chờ xác minh. Bạn có thể đăng nhập sau vài giây khi hệ thống hoàn tất đồng bộ.',
          [{ text: 'Đến đăng nhập', onPress: navigation.goBack }],
        );
        return;
      }

      await login(auth.accessToken, auth.refreshToken, auth.expiresIn, auth.refreshTokenExpiresAt, driverProfile);
      await submitRegistrationDocuments(driverProfile.id);

      Alert.alert(
        'Đăng ký thành công',
        'Hồ sơ tài xế đã được tạo và đang chờ xác minh.',
        [{
          text: 'Vào ứng dụng',
          onPress: () => navigation.reset({ index: 0, routes: [{ name: 'HomeTabs', params: { screen: 'Home' } }] }),
        }],
        { cancelable: false },
      );
    } catch (error: unknown) {
      Alert.alert('Đăng ký chưa thành công', getRegistrationErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Best-effort: the driver's account already exists at this point, so a
  // failure here must never look like registration itself failed.
  const submitRegistrationDocuments = async (driverId: string) => {
    if (!licensePhotoUri && !vehiclePhotoUri) return;

    try {
      const [licenseImageUrl, vehicleImageUrl] = await Promise.all([
        licensePhotoUri ? storageApi.uploadDriverDocument(licensePhotoUri, 'license', driverId) : Promise.resolve(undefined),
        vehiclePhotoUri ? storageApi.uploadDriverDocument(vehiclePhotoUri, 'vehicle-registration', driverId) : Promise.resolve(undefined),
      ]);

      await documentApi.submitDriverDocuments({
        licenseImageUrl,
        vehicleImageUrl,
        vehiclePlateNumber: vehiclePlateNumber.trim() || undefined,
        vehicleType: vehicleType.trim() || undefined,
        vehicleBrand: vehicleBrand.trim() || undefined,
        vehicleMaxWeightKg: parseOptionalNumber(vehicleMaxWeightKg),
        vehicleBoxLengthCm: parseOptionalNumber(vehicleBoxLengthCm),
        vehicleBoxWidthCm: parseOptionalNumber(vehicleBoxWidthCm),
        vehicleBoxHeightCm: parseOptionalNumber(vehicleBoxHeightCm),
        vehicleInspectionExpiryDate: vehicleInspectionExpiryDate.trim() || undefined,
      });
    } catch (error) {
      console.warn('[RegisterScreen] Could not save registration documents, will need to be resubmitted later:', error);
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
          <ScanCard
            title="Quét Giấy phép lái xe bằng AI"
            hint="Chụp ảnh GPLX để tự động điền họ tên, số GPLX và hạng bên dưới."
            photoUri={licensePhotoUri}
            isScanning={isScanningLicense}
            onPress={handleScanLicense}
          />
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

          <Text style={styles.sectionTitle}>Thông tin phương tiện (không bắt buộc)</Text>
          <ScanCard
            title="Quét Giấy đăng kiểm xe bằng AI"
            hint="Chụp ảnh giấy đăng kiểm để tự động điền biển số, loại xe... bên dưới."
            photoUri={vehiclePhotoUri}
            isScanning={isScanningVehicle}
            onPress={handleScanVehicle}
          />
          <Field
            icon="car-sport-outline"
            label="Biển số xe"
            placeholder="51H-123.45"
            value={vehiclePlateNumber}
            onChangeText={setVehiclePlateNumber}
            autoCapitalize="characters"
          />
          <Field
            icon="cube-outline"
            label="Loại xe"
            placeholder="Xe tải, xe máy..."
            value={vehicleType}
            onChangeText={setVehicleType}
          />
          <Field
            icon="pricetag-outline"
            label="Nhãn hiệu"
            placeholder="Honda, Hino..."
            value={vehicleBrand}
            onChangeText={setVehicleBrand}
          />
          <Field
            icon="speedometer-outline"
            label="Tải trọng hàng hóa cho phép (kg)"
            placeholder="1000"
            value={vehicleMaxWeightKg}
            onChangeText={setVehicleMaxWeightKg}
            keyboardType="numeric"
          />
          <Field
            icon="resize-outline"
            label="Kích thước thùng hàng - Dài (cm)"
            placeholder="420"
            value={vehicleBoxLengthCm}
            onChangeText={setVehicleBoxLengthCm}
            keyboardType="numeric"
          />
          <Field
            icon="resize-outline"
            label="Kích thước thùng hàng - Rộng (cm)"
            placeholder="200"
            value={vehicleBoxWidthCm}
            onChangeText={setVehicleBoxWidthCm}
            keyboardType="numeric"
          />
          <Field
            icon="resize-outline"
            label="Kích thước thùng hàng - Cao (cm)"
            placeholder="220"
            value={vehicleBoxHeightCm}
            onChangeText={setVehicleBoxHeightCm}
            keyboardType="numeric"
          />
          <Field
            icon="calendar-outline"
            label="Hạn kiểm định"
            placeholder="dd/mm/yyyy"
            value={vehicleInspectionExpiryDate}
            onChangeText={setVehicleInspectionExpiryDate}
          />
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={18} color="#0056D2" />
            <Text style={styles.noticeText}>
              Xe của bạn sẽ được thêm vào hệ thống ngay sau khi đăng ký. Admin có thể đối chiếu lại với ảnh giấy đăng kiểm nếu cần.
            </Text>
          </View>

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

interface ScanCardProps {
  title: string;
  hint: string;
  photoUri: string | null;
  isScanning: boolean;
  onPress: () => void;
}

const ScanCard = ({ title, hint, photoUri, isScanning, onPress }: ScanCardProps) => (
  <TouchableOpacity style={styles.scanCard} onPress={onPress} disabled={isScanning} activeOpacity={0.85}>
    {photoUri ? (
      <Image source={{ uri: photoUri }} style={styles.scanThumbnail} />
    ) : (
      <View style={styles.scanIconCircle}>
        <Ionicons name="camera-outline" size={22} color="#0056D2" />
      </View>
    )}
    <View style={styles.scanTextGroup}>
      <Text style={styles.scanTitle}>{title}</Text>
      <Text style={styles.scanHint}>
        {isScanning ? 'Đang đọc thông tin từ ảnh...' : photoUri ? 'Đã quét — chạm để chụp lại' : hint}
      </Text>
    </View>
    {isScanning ? (
      <ActivityIndicator color="#0056D2" />
    ) : (
      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
    )}
  </TouchableOpacity>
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
  scanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    backgroundColor: '#F0F7FF',
  },
  scanIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  scanThumbnail: {
    width: 42,
    height: 42,
    borderRadius: 12,
  },
  scanTextGroup: {
    flex: 1,
  },
  scanTitle: {
    color: '#0F172A',
    fontSize: 13,
    fontWeight: '800',
  },
  scanHint: {
    marginTop: 2,
    color: '#64748B',
    fontSize: 11.5,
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
