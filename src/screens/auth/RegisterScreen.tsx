import React, { useEffect, useRef, useState } from 'react';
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
import { fleetApi } from '../../api/fleetApi';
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

interface Step {
  key: string;
  title: string;
  fullTitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const STEPS: Step[] = [
  { key: 'personal', title: 'Cá nhân', fullTitle: 'Thông tin cá nhân', icon: 'person-outline' },
  { key: 'license', title: 'Giấy tờ', fullTitle: 'Thông tin giấy tờ', icon: 'card-outline' },
  { key: 'vehicle', title: 'Phương tiện', fullTitle: 'Thông tin phương tiện', icon: 'car-outline' },
  { key: 'security', title: 'Bảo mật', fullTitle: 'Bảo mật tài khoản', icon: 'lock-closed-outline' },
];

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
  const setVehicle = useAuthStore((state) => state.setVehicle);
  const scrollRef = useRef<ScrollView>(null);
  const [currentStep, setCurrentStep] = useState(0);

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

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [currentStep]);

  const scanDocumentPhoto = async (
    source: 'camera' | 'library',
    documentType: 'DRIVER_LICENSE' | 'VEHICLE_REGISTRATION',
    setPhotoUri: (uri: string) => void,
    setScanning: (value: boolean) => void,
    applyFields: (fields: DriverLicenseFields | VehicleRegistrationFields) => void,
  ) => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert(
        'Quyền truy cập',
        source === 'camera'
          ? 'Vui lòng cấp quyền mở máy ảnh để chụp giấy tờ.'
          : 'Vui lòng cấp quyền truy cập thư viện ảnh để chọn ảnh giấy tờ.',
      );
      return;
    }

    const pickerOptions = {
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(pickerOptions)
        : await ImagePicker.launchImageLibraryAsync(pickerOptions);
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

  const pickDocumentPhoto = (
    documentType: 'DRIVER_LICENSE' | 'VEHICLE_REGISTRATION',
    setPhotoUri: (uri: string) => void,
    setScanning: (value: boolean) => void,
    applyFields: (fields: DriverLicenseFields | VehicleRegistrationFields) => void,
  ) => {
    Alert.alert('Thêm ảnh giấy tờ', 'Chọn nguồn ảnh', [
      {
        text: 'Chụp ảnh mới',
        onPress: () => scanDocumentPhoto('camera', documentType, setPhotoUri, setScanning, applyFields),
      },
      {
        text: 'Chọn từ thư viện',
        onPress: () => scanDocumentPhoto('library', documentType, setPhotoUri, setScanning, applyFields),
      },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const handleScanLicense = () =>
    pickDocumentPhoto('DRIVER_LICENSE', setLicensePhotoUri, setIsScanningLicense, (fields) => {
      const license = fields as DriverLicenseFields;
      if (license.fullName) setFullName(license.fullName);
      if (license.licenseNumber) setLicenseNumber(license.licenseNumber);
      if (license.licenseClass) setLicenseClass(license.licenseClass);
    });

  const handleScanVehicle = () =>
    pickDocumentPhoto('VEHICLE_REGISTRATION', setVehiclePhotoUri, setIsScanningVehicle, (fields) => {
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

  const validatePersonalStep = async (checkDuplicate = true) => {
    if (!fullName.trim() || !phoneNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền họ tên và số điện thoại.');
      return false;
    }
    if (checkDuplicate) {
      try {
        const { exists, message } = await authApi.checkExists({ phoneNumber: phoneNumber.trim() });
        if (exists) {
          Alert.alert('Số điện thoại đã tồn tại', message || 'Số điện thoại này đã được đăng ký, vui lòng dùng số khác.');
          return false;
        }
      } catch (error) {
        // Không chặn đăng ký nếu chỉ là lỗi mạng lúc kiểm tra — server vẫn
        // tự chặn trùng số điện thoại ở bước tạo tài khoản cuối cùng.
        console.warn('[RegisterScreen] Could not check phone number uniqueness:', error);
      }
    }
    return true;
  };

  const validateLicenseStep = async (checkDuplicate = true) => {
    if (!nationalId.trim() || !licenseNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền số CCCD và số giấy phép lái xe.');
      return false;
    }
    if (checkDuplicate) {
      try {
        const { exists, message } = await authApi.checkExists({ nationalId: nationalId.trim() });
        if (exists) {
          Alert.alert('Số CCCD đã tồn tại', message || 'Số CCCD này đã được đăng ký, vui lòng kiểm tra lại.');
          return false;
        }
      } catch (error) {
        console.warn('[RegisterScreen] Could not check national ID uniqueness:', error);
      }
    }
    return true;
  };

  const validateVehicleStep = () => {
    if (!vehiclePlateNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập biển số xe.');
      return false;
    }
    const maxWeight = parseOptionalNumber(vehicleMaxWeightKg);
    if (maxWeight === undefined || maxWeight <= 0) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tải trọng hàng hóa cho phép.');
      return false;
    }
    const boxLength = parseOptionalNumber(vehicleBoxLengthCm);
    const boxWidth = parseOptionalNumber(vehicleBoxWidthCm);
    const boxHeight = parseOptionalNumber(vehicleBoxHeightCm);
    if (
      boxLength === undefined || boxLength <= 0 ||
      boxWidth === undefined || boxWidth <= 0 ||
      boxHeight === undefined || boxHeight <= 0
    ) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ kích thước thùng hàng (dài, rộng, cao).');
      return false;
    }
    return true;
  };

  const validateSecurityStep = () => {
    if (!password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng đặt mật khẩu cho tài khoản.');
      return false;
    }
    if (password.length < 8) {
      Alert.alert('Mật khẩu chưa đủ mạnh', 'Mật khẩu cần có ít nhất 8 ký tự.');
      return false;
    }
    if (password !== confirmPassword) {
      Alert.alert('Mật khẩu không khớp', 'Vui lòng xác nhận lại mật khẩu.');
      return false;
    }
    return true;
  };

  const handleBack = () => {
    if (isSubmitting) return;
    if (currentStep === 0) {
      navigation.goBack();
      return;
    }
    setCurrentStep((step) => step - 1);
  };

  const handleNext = async () => {
    if (isSubmitting) return;

    if (currentStep === 0) {
      setIsSubmitting(true);
      const ok = await validatePersonalStep();
      setIsSubmitting(false);
      if (!ok) return;
      setCurrentStep(1);
      return;
    }

    if (currentStep === 1) {
      setIsSubmitting(true);
      const ok = await validateLicenseStep();
      setIsSubmitting(false);
      if (!ok) return;
      setCurrentStep(2);
      return;
    }

    if (currentStep === 2) {
      if (!validateVehicleStep()) return;
      setCurrentStep(3);
      return;
    }

    handleRegister();
  };

  const handleRegister = async () => {
    if (!API_CONFIG.IS_GATEWAY_CONFIGURED) {
      Alert.alert(
        'Chưa cấu hình API',
        'Bản Preview này chưa có EXPO_PUBLIC_API_GATEWAY_URL. Hãy build lại ứng dụng sau khi cấu hình EAS Preview.',
      );
      return;
    }

    if (
      !(await validatePersonalStep(false)) ||
      !(await validateLicenseStep(false)) ||
      !validateVehicleStep() ||
      !validateSecurityStep()
    ) {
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

      // login() flips the auth token, which switches AppNavigator to
      // HomeTabs immediately. Show the success alert right away instead of
      // waiting on document upload, otherwise it pops up late on top of the
      // already-visible Home screen. Document submission is best-effort
      // (see submitRegistrationDocuments), so let it run in the background.
      Alert.alert(
        'Đăng ký thành công',
        'Hồ sơ tài xế đã được tạo và đang chờ xác minh.',
        [{ text: 'Vào ứng dụng' }],
        { cancelable: false },
      );
      submitRegistrationDocuments(driverProfile.id, driverProfile.userId, auth.accessToken);
    } catch (error: unknown) {
      Alert.alert('Đăng ký chưa thành công', getRegistrationErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Best-effort: the driver's account already exists at this point, so a
  // failure here must never look like registration itself failed.
  const submitRegistrationDocuments = async (driverId: string, userId: string, accessToken: string) => {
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

      // fleet-service links current_vehicle_id off the back of the event this
      // just triggered (RabbitMQ), so it may not be visible yet the instant
      // submitDriverDocuments returns. Poll briefly, same as the driver-profile
      // wait above, then push it into the store so the Profile screen reflects
      // the already-attached vehicle without requiring a fresh login.
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const refreshedDriver = await authApi.getDriverProfile(userId, accessToken);
          if (refreshedDriver.currentVehicleId) {
            const vehicle = await fleetApi.getVehicleById(refreshedDriver.currentVehicleId, accessToken);
            setVehicle(vehicle);
            break;
          }
        } catch {
          // keep retrying below
        }
        if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    } catch (error) {
      console.warn('[RegisterScreen] Could not save registration documents, will need to be resubmitted later:', error);
    }
  };

  const isLastStep = currentStep === STEPS.length - 1;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack} disabled={isSubmitting}>
          <Ionicons name="arrow-back" size={20} color="#0056D2" />
          <Text style={styles.backText}>{currentStep === 0 ? 'Đăng nhập' : 'Quay lại'}</Text>
        </TouchableOpacity>
        <StepIndicator currentStep={currentStep} />
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.iconCircle}>
            <Ionicons name={STEPS[currentStep].icon} size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.title}>{STEPS[currentStep].fullTitle}</Text>
          <Text style={styles.subtitle}>Bước {currentStep + 1}/{STEPS.length} — Tạo hồ sơ để nhận chuyến. Hồ sơ mới sẽ được xác minh trước khi hoạt động.</Text>
        </View>

        <View style={styles.form}>
          {currentStep === 0 && (
            <>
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
            </>
          )}

          {currentStep === 1 && (
            <>
              <ScanCard
                title="Quét Giấy phép lái xe bằng AI"
                hint="Chụp hoặc chọn ảnh GPLX có sẵn để tự động điền họ tên, số GPLX và hạng bên dưới."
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
            </>
          )}

          {currentStep === 2 && (
            <>
              <ScanCard
                title="Quét Giấy đăng kiểm xe bằng AI"
                hint="Chụp hoặc chọn ảnh giấy đăng kiểm có sẵn để tự động điền biển số, loại xe... bên dưới."
                photoUri={vehiclePhotoUri}
                isScanning={isScanningVehicle}
                onPress={handleScanVehicle}
              />
              <Field
                icon="car-sport-outline"
                label="Biển số xe *"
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
                label="Tải trọng hàng hóa cho phép (kg) *"
                placeholder="1000"
                value={vehicleMaxWeightKg}
                onChangeText={setVehicleMaxWeightKg}
                keyboardType="numeric"
              />
              <Field
                icon="resize-outline"
                label="Kích thước thùng hàng - Dài (cm) *"
                placeholder="420"
                value={vehicleBoxLengthCm}
                onChangeText={setVehicleBoxLengthCm}
                keyboardType="numeric"
              />
              <Field
                icon="resize-outline"
                label="Kích thước thùng hàng - Rộng (cm) *"
                placeholder="200"
                value={vehicleBoxWidthCm}
                onChangeText={setVehicleBoxWidthCm}
                keyboardType="numeric"
              />
              <Field
                icon="resize-outline"
                label="Kích thước thùng hàng - Cao (cm) *"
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
                  Các mục có dấu * là bắt buộc. Xe của bạn sẽ được thêm vào hệ thống ngay sau khi đăng ký, admin có thể đối chiếu lại với ảnh giấy đăng kiểm nếu cần.
                </Text>
              </View>
            </>
          )}

          {currentStep === 3 && (
            <>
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
                  Bạn sẽ cần bổ sung ảnh giấy tờ trong bước xác minh hồ sơ nếu chưa chụp ở các bước trước.
                </Text>
              </View>
            </>
          )}

          <View style={styles.footerRow}>
            {currentStep > 0 && (
              <TouchableOpacity
                style={[styles.secondaryButton, isSubmitting && styles.submitButtonDisabled]}
                onPress={handleBack}
                disabled={isSubmitting}>
                <Text style={styles.secondaryButtonText}>Quay lại</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleNext}
              disabled={isSubmitting}>
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>{isLastStep ? 'TẠO HỒ SƠ TÀI XẾ' : 'TIẾP TỤC'}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const StepIndicator = ({ currentStep }: { currentStep: number }) => (
  <View style={styles.stepIndicator}>
    {STEPS.map((step, index) => {
      const isCompleted = index < currentStep;
      const isActive = index === currentStep;
      return (
        <React.Fragment key={step.key}>
          <View
            style={[
              styles.stepDot,
              isCompleted && styles.stepDotCompleted,
              isActive && styles.stepDotActive,
            ]}>
            {isCompleted ? (
              <Ionicons name="checkmark" size={12} color="#FFFFFF" />
            ) : (
              <Text style={[styles.stepDotText, isActive && styles.stepDotTextActive]}>{index + 1}</Text>
            )}
          </View>
          {index < STEPS.length - 1 && (
            <View style={[styles.stepConnector, isCompleted && styles.stepConnectorCompleted]} />
          )}
        </React.Fragment>
      );
    })}
  </View>
);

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
        {isScanning ? 'Đang đọc thông tin từ ảnh...' : photoUri ? 'Đã quét — chạm để chọn ảnh khác' : hint}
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
  topBar: {
    paddingTop: Platform.OS === 'ios' ? 54 : 20,
    paddingHorizontal: 24,
    paddingBottom: 12,
    backgroundColor: '#F4F7FA',
  },
  scroll: {
    padding: 24,
    paddingTop: 8,
    paddingBottom: 40,
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 8,
    paddingRight: 12,
    marginBottom: 6,
  },
  backText: {
    color: '#0056D2',
    fontSize: 14,
    fontWeight: '800',
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2E8F0',
  },
  stepDotActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#0056D2',
  },
  stepDotCompleted: {
    backgroundColor: '#0056D2',
  },
  stepDotText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
  },
  stepDotTextActive: {
    color: '#0056D2',
  },
  stepConnector: {
    flex: 1,
    height: 2,
    marginHorizontal: 4,
    backgroundColor: '#E2E8F0',
  },
  stepConnectorCompleted: {
    backgroundColor: '#0056D2',
  },
  header: {
    marginTop: 10,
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
    fontSize: 26,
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
  footerRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
  secondaryButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    minWidth: 108,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  secondaryButtonText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  submitButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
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
