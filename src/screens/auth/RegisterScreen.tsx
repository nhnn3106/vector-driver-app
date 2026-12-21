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
  View,
} from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';

import { authApi } from '../../api/authApi';
import { confirmPhoneCode, PhoneAuthError, sendPhoneCode, type PhoneConfirmation } from '../../services/firebasePhoneAuth';
import {
  documentApi,
  DocumentType,
  DriverLicenseFields,
  isExpiredDocumentError,
  isWrongDocumentTypeError,
  NationalIdFields,
  VehicleRegistrationFields,
} from '../../api/documentApi';
import { fleetApi } from '../../api/fleetApi';
import { storageApi } from '../../api/storageApi';
import { useAuthStore } from '../../store/useAuthStore';
import { Driver } from '../../types';
import { API_CONFIG } from '../../constants/config';
import { persistPickedPhoto } from '../../utils/pickedPhoto';
import { documentExpiryProblem, expiredDocumentWarning } from '../../utils/documentExpiry';
import { hasFullIdentity, identityMismatch, ownerMismatchWarning, ScannedIdentity } from '../../utils/identityMatch';

type ScannedFields = NationalIdFields | DriverLicenseFields | VehicleRegistrationFields;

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
  { key: 'account', title: 'Tài khoản', fullTitle: 'Thông tin tài khoản', icon: 'person-outline' },
  { key: 'license', title: 'Giấy tờ', fullTitle: 'Thông tin giấy tờ', icon: 'card-outline' },
  { key: 'vehicle', title: 'Phương tiện', fullTitle: 'Thông tin phương tiện', icon: 'car-outline' },
];

// Chỉ số bước theo đúng thứ tự STEPS ở trên.
const STEP = { account: 0, license: 1, vehicle: 2 } as const;

// Khớp regex của iam-service (RegisterPhoneCheckRequest).
const PHONE_REGEX = /^(0|\+84)[35789][0-9]{8}$/;
// Chờ giữa 2 lần gửi lại mã SMS (Firebase cũng tự chặn khi gửi dồn dập).
const OTP_RESEND_COOLDOWN_SECONDS = 60;

const normalizePhone = (value: string) => value.replace(/[\s.-]/g, '');

const getApiErrorMessage = (error: unknown, fallback: string) =>
  (axios.isAxiosError(error) && error.response?.data?.message)
  || (error instanceof PhoneAuthError && error.message)
  || fallback;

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
  // true khi họ tên do AI đọc từ ảnh GPLX — khi đó khoá không cho sửa tay.
  const [isNameFromLicense, setIsNameFromLicense] = useState(false);
  // Họ tên + ngày sinh AI đọc được trên từng giấy: CCCD và GPLX phải cùng một người.
  const [nationalIdIdentity, setNationalIdIdentity] = useState<ScannedIdentity | null>(null);
  const [licenseIdentity, setLicenseIdentity] = useState<ScannedIdentity | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseClass, setLicenseClass] = useState('B2');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Chữ hiện trên nút khi đang làm bước dài (vd. tải giấy tờ lên sau khi tạo tài khoản).
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);

  // Ảnh chân dung (selfie) bắt buộc: admin đối chiếu với ảnh GPLX khi duyệt, doanh
  // nghiệp thấy khi tài xế nhận đơn của họ.
  const [portraitUri, setPortraitUri] = useState<string | null>(null);

  // Ảnh CCCD hai mặt: admin đối chiếu số CCCD tài xế khai khi duyệt KYC.
  const [nationalIdFrontUri, setNationalIdFrontUri] = useState<string | null>(null);
  const [nationalIdBackUri, setNationalIdBackUri] = useState<string | null>(null);
  const [isScanningNationalId, setIsScanningNationalId] = useState(false);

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

  // Xác minh SĐT bằng OTP ở bước Tài khoản. Token chỉ hợp lệ cho đúng số đã xác
  // minh (verifiedPhone) và trong thời hạn server cấp (phoneTokenExpiresAt).
  const [otp, setOtp] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState<string | null>(null);
  const [phoneTokenExpiresAt, setPhoneTokenExpiresAt] = useState(0);
  // Phiên chờ nhập mã do Firebase gửi (Firebase Phone Auth).
  const confirmationRef = useRef<PhoneConfirmation | null>(null);

  const normalizedPhone = normalizePhone(phoneNumber);
  const isPhoneVerified = !!phoneVerificationToken && verifiedPhone === normalizedPhone;
  const isOtpPending = !isPhoneVerified && otpSentTo === normalizedPhone;

  // Báo ngay khi CCCD và GPLX vừa quét không cùng một người (bước kiểm vẫn chặn khi bấm tiếp/gửi).
  useEffect(() => {
    const problem = identityMismatch(nationalIdIdentity, licenseIdentity);
    if (problem) Alert.alert('CCCD và GPLX không cùng một người', problem);
  }, [nationalIdIdentity, licenseIdentity]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [currentStep]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const resetPhoneVerification = () => {
    setOtp('');
    setOtpSentTo(null);
    setVerifiedPhone(null);
    setPhoneVerificationToken(null);
    setPhoneTokenExpiresAt(0);
  };

  // Đổi số thì mã đã gửi / kết quả xác minh của số cũ không còn giá trị.
  const handlePhoneChange = (value: string) => {
    setPhoneNumber(value);
    if (normalizePhone(value) !== otpSentTo) {
      setOtp('');
      setOtpSentTo(null);
    }
  };

  const sendRegistrationOtp = async () => {
    setIsSubmitting(true);
    try {
      // Kiểm số chưa đăng ký trước để không tốn SMS, rồi Firebase gửi mã.
      await authApi.checkRegistrationPhone(normalizedPhone);
      confirmationRef.current = await sendPhoneCode(normalizedPhone);
      setOtp('');
      setOtpSentTo(normalizedPhone);
      setResendIn(OTP_RESEND_COOLDOWN_SECONDS);
      Alert.alert('Đã gửi mã', `Mã xác thực đã được gửi tới ${normalizedPhone}.`);
    } catch (error: unknown) {
      Alert.alert('Không gửi được mã', getApiErrorMessage(error, 'Vui lòng kiểm tra số điện thoại và thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmRegistrationOtp = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      Alert.alert('Mã chưa đúng', 'Mã xác thực gồm 6 chữ số.');
      return false;
    }
    setIsSubmitting(true);
    try {
      const firebaseIdToken = await confirmPhoneCode(confirmationRef.current, otp.trim());
      const result = await authApi.verifyRegistrationPhone(firebaseIdToken);
      setPhoneVerificationToken(result.phoneVerificationToken);
      setVerifiedPhone(normalizedPhone);
      setPhoneTokenExpiresAt(Date.now() + result.expiresInSeconds * 1000);
      setOtp('');
      return true;
    } catch (error: unknown) {
      Alert.alert('Xác minh thất bại', getApiErrorMessage(error, 'Mã xác thực không đúng hoặc đã hết hạn.'));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  /** documentType null: chỉ lấy ảnh, không quét AI. Mọi ô giấy tờ đều quét để kiểm đúng loại giấy tờ. */
  const scanDocumentPhoto = async (
    source: 'camera' | 'library',
    documentType: DocumentType | null,
    setPhotoUri: (uri: string | null) => void,
    setScanning: (value: boolean) => void,
    applyFields: (fields: ScannedFields) => void,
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

    const uri = await persistPickedPhoto(result.assets[0].uri);
    setPhotoUri(uri);
    if (!documentType) return;
    setScanning(true);
    try {
      const fields = await documentApi.scanDocument(documentType, uri);
      applyFields(fields);
    } catch (error: unknown) {
      const message = axios.isAxiosError(error)
        ? error.response?.data?.message || 'Không đọc được thông tin từ ảnh.'
        : 'Không đọc được thông tin từ ảnh.';
      if (isWrongDocumentTypeError(error)) {
        // Ảnh không đúng loại giấy tờ của ô này: bỏ ảnh, không điền gì, báo cho người dùng.
        setPhotoUri(null);
        Alert.alert('Sai loại giấy tờ', message);
        return;
      }
      if (documentType === 'NATIONAL_ID_BACK') return; // mặt sau không có trường để điền: lỗi dịch vụ AI không chặn người dùng
      if (isExpiredDocumentError(error)) {
        // Giấy đã hết hạn không dùng để đăng ký được: bỏ ảnh, không cho tự nhập thay.
        setPhotoUri(null);
        Alert.alert('Giấy tờ đã hết hạn', message);
        return;
      }
      Alert.alert(
        'Không tự điền được',
        `${message} Bạn vẫn có thể tự nhập thông tin bên dưới.`,
      );
    } finally {
      setScanning(false);
    }
  };

  const pickDocumentPhoto = (
    documentType: DocumentType | null,
    setPhotoUri: (uri: string | null) => void,
    setScanning: (value: boolean) => void,
    applyFields: (fields: ScannedFields) => void,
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

  const handleTakePortrait = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') {
      Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền mở máy ảnh để chụp ảnh chân dung.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      cameraType: ImagePicker.CameraType.front,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets?.[0]) return;
    setPortraitUri(await persistPickedPhoto(result.assets[0].uri));
  };

  const handleScanNationalIdFront = () =>
    pickDocumentPhoto('NATIONAL_ID', setNationalIdFrontUri, setIsScanningNationalId, (fields) => {
      const card = fields as NationalIdFields;
      if (card.nationalId) setNationalId(card.nationalId);
      setNationalIdIdentity({ fullName: card.fullName, dateOfBirth: card.dateOfBirth });
    });

  const handlePickNationalIdBack = () =>
    pickDocumentPhoto('NATIONAL_ID_BACK', setNationalIdBackUri, () => undefined, () => undefined);

  const handleScanLicense = () =>
    pickDocumentPhoto('DRIVER_LICENSE', setLicensePhotoUri, setIsScanningLicense, (fields) => {
      const license = fields as DriverLicenseFields;
      if (license.fullName) setFullName(license.fullName);
      setIsNameFromLicense(!!license.fullName || isNameFromLicense);
      if (license.licenseNumber) setLicenseNumber(license.licenseNumber);
      if (license.licenseClass) setLicenseClass(license.licenseClass);
      if (license.expiryDate) setLicenseExpiryDate(license.expiryDate);
      setLicenseIdentity({ fullName: license.fullName, dateOfBirth: license.dateOfBirth });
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
      const ownerWarning = ownerMismatchWarning(vehicle.ownerName, licenseIdentity?.fullName ?? fullName);
      if (ownerWarning) Alert.alert('Chủ xe khác tài xế', ownerWarning);
      // Đăng kiểm hết hạn: vẫn tự điền và nhận hồ sơ, chỉ báo cho tài xế biết.
      const warning = expiredDocumentWarning(vehicle.inspectionExpiryDate, 'đăng kiểm');
      if (warning) Alert.alert('Giấy đăng kiểm đã hết hạn', warning);
    });

  // Kiểm tra dữ liệu nhập ở bước Tài khoản (chưa xét OTP). Trùng SĐT do chính
  // API gửi OTP chặn, nên không gọi check-exists riêng nữa.
  const validatePersonalFields = () => {
    if (!normalizedPhone) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền số điện thoại.');
      return false;
    }
    if (!PHONE_REGEX.test(normalizedPhone)) {
      Alert.alert('Số điện thoại không hợp lệ', 'Vui lòng nhập số di động Việt Nam, ví dụ 0912345678.');
      return false;
    }
    return true;
  };

  const validatePhoneVerified = () => {
    if (!isPhoneVerified) {
      Alert.alert('Chưa xác minh số điện thoại', 'Vui lòng xác minh số điện thoại bằng mã OTP.');
      return false;
    }
    if (Date.now() >= phoneTokenExpiresAt) {
      resetPhoneVerification();
      Alert.alert('Phiên xác minh đã hết hạn', 'Vui lòng xác minh lại số điện thoại.');
      return false;
    }
    return true;
  };

  const validateLicenseStep = async (checkDuplicate = true) => {
    if (!portraitUri) {
      Alert.alert('Thiếu ảnh chân dung', 'Vui lòng chụp ảnh chân dung của bạn bằng camera trước.');
      return false;
    }
    if (!licensePhotoUri) {
      Alert.alert('Thiếu ảnh GPLX', 'Vui lòng chụp mặt trước giấy phép lái xe.');
      return false;
    }
    if (!fullName.trim()) {
      Alert.alert('Chưa có họ tên', 'Chưa đọc được họ tên từ GPLX. Vui lòng chụp lại ảnh GPLX rõ nét hơn.');
      return false;
    }
    if (!nationalIdFrontUri || !nationalIdBackUri) {
      Alert.alert('Thiếu ảnh CCCD', 'Vui lòng chụp CCCD cả mặt trước và mặt sau.');
      return false;
    }
    const identityProblem = identityMismatch(nationalIdIdentity, licenseIdentity);
    if (identityProblem) {
      Alert.alert('CCCD và GPLX không cùng một người', identityProblem);
      return false;
    }
    if (!nationalId.trim() || !licenseNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng điền số CCCD và số giấy phép lái xe.');
      return false;
    }
    if (!/^\d{9,12}$/.test(nationalId.trim())) {
      Alert.alert('Số CCCD không hợp lệ', 'Số CCCD gồm 12 chữ số.');
      return false;
    }
    const licenseExpiryProblem = documentExpiryProblem(licenseExpiryDate, 'GPLX', true);
    if (licenseExpiryProblem) {
      Alert.alert('Hạn GPLX', licenseExpiryProblem);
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
    if (!vehiclePhotoUri) {
      Alert.alert('Thiếu ảnh giấy đăng kiểm', 'Vui lòng chụp giấy đăng kiểm xe.');
      return false;
    }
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
    const inspectionExpiryProblem = documentExpiryProblem(vehicleInspectionExpiryDate, 'đăng kiểm', false, new Date(), false);
    if (inspectionExpiryProblem) {
      Alert.alert('Hạn đăng kiểm', inspectionExpiryProblem);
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

    if (currentStep === STEP.account) {
      if (!validatePersonalFields()) return;
      if (!isPhoneVerified) {
        // Chưa gửi mã cho số này → gửi; đã gửi → xác nhận mã rồi kiểm mật khẩu.
        if (!isOtpPending) {
          await sendRegistrationOtp();
          return;
        }
        if (!(await confirmRegistrationOtp())) return;
      }
      if (!validateSecurityStep()) return;
      setCurrentStep(STEP.license);
      return;
    }

    if (currentStep === STEP.license) {
      setIsSubmitting(true);
      const ok = await validateLicenseStep();
      setIsSubmitting(false);
      if (!ok) return;
      setCurrentStep(STEP.vehicle);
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

    if (!validatePersonalFields() || !validatePhoneVerified() || !validateSecurityStep()) {
      setCurrentStep(STEP.account);
      return;
    }
    if (
      !(await validateLicenseStep(false)) ||
      !validateVehicleStep()
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await authApi.registerDriver({
        fullName: fullName.trim(),
        phoneNumber: normalizedPhone,
        password,
        nationalId: nationalId.trim(),
        licenseNumber: licenseNumber.trim(),
        licenseClass: licenseClass.trim() || undefined,
        phoneVerificationToken: phoneVerificationToken!,
      });

      // The Fleet driver projection is created asynchronously off the back
      // of this registration (RabbitMQ), so it may not exist yet the instant
      // registerDriver returns. Give it a few seconds before giving up.
      const currentUser = await authApi.getCurrentUser(auth.accessToken);

      // Chờ hồ sơ Fleet và tải giấy tờ chạy SONG SONG: trước đây phải chờ đồng bộ
      // xong rồi mới tải ảnh, cộng dồn thời gian. driverId chỉ là gợi ý đường dẫn
      // S3 (storage-service không bắt buộc) nên không cần đợi có hồ sơ mới tải.
      const waitForDriverProfile = async (): Promise<Driver | null> => {
        for (let attempt = 0; attempt < 12; attempt++) {
          try {
            return await authApi.getDriverProfile(currentUser.id, auth.accessToken);
          } catch {
            if (attempt < 11) await new Promise((resolve) => setTimeout(resolve, 700));
          }
        }
        return null;
      };

      // Tài khoản đã tạo xong: tải ảnh lên S3 và lưu hồ sơ bằng token vừa nhận.
      // Lỗi thì hỏi thử lại (không đăng ký lại), vì admin cần ảnh để duyệt KYC.
      setSubmitStatus('Đang tải giấy tờ lên...');
      const [driverProfile] = await Promise.all([
        waitForDriverProfile(),
        uploadDocumentsWithRetry(auth.accessToken),
      ]);
      setSubmitStatus(null);

      if (!driverProfile) {
        Alert.alert(
          'Đăng ký thành công',
          'Hồ sơ tài xế đã được tạo và đang chờ xác minh. Bạn có thể đăng nhập sau vài giây khi hệ thống hoàn tất đồng bộ.',
          [{ text: 'Đến đăng nhập', onPress: navigation.goBack }],
        );
        return;
      }

      await login(
        auth.accessToken,
        auth.refreshToken,
        auth.expiresIn,
        auth.refreshTokenExpiresAt,
        driverProfile,
        currentUser.driverProfile?.verifyStatus ?? 'PENDING',
      );

      // login() flips the auth token, which switches AppNavigator straight to
      // the VerificationPendingScreen (new driver accounts always start
      // PENDING) — that screen is now the "đang chờ xác minh" notification,
      // so no separate alert is shown here. Documents were already saved above;
      // only the fleet vehicle link is picked up in the background.
      refreshAttachedVehicle(driverProfile.userId, auth.accessToken);
    } catch (error: unknown) {
      Alert.alert('Đăng ký chưa thành công', getRegistrationErrorMessage(error));
    } finally {
      setSubmitStatus(null);
      setIsSubmitting(false);
    }
  };

  /** Tải ảnh chân dung, CCCD, GPLX, đăng kiểm lên S3 rồi lưu vào hồ sơ tài xế (iam-service). */
  const uploadRegistrationDocuments = async (accessToken: string, driverId?: string) => {
    const [portraitImageUrl, nationalIdFrontImageUrl, nationalIdBackImageUrl, licenseImageUrl, vehicleImageUrl] = await Promise.all([
      portraitUri ? storageApi.uploadDriverDocument(portraitUri, 'portrait', driverId, accessToken) : Promise.resolve(undefined),
      nationalIdFrontUri ? storageApi.uploadDriverDocument(nationalIdFrontUri, 'national-id', driverId, accessToken) : Promise.resolve(undefined),
      nationalIdBackUri ? storageApi.uploadDriverDocument(nationalIdBackUri, 'national-id', driverId, accessToken) : Promise.resolve(undefined),
      licensePhotoUri ? storageApi.uploadDriverDocument(licensePhotoUri, 'license', driverId, accessToken) : Promise.resolve(undefined),
      vehiclePhotoUri ? storageApi.uploadDriverDocument(vehiclePhotoUri, 'vehicle-registration', driverId, accessToken) : Promise.resolve(undefined),
    ]);

    await documentApi.submitDriverDocuments({
        portraitImageUrl,
        nationalIdFrontImageUrl,
        nationalIdBackImageUrl,
        licenseImageUrl,
        licenseExpiryDate: licenseExpiryDate.trim() || undefined,
        ...(hasFullIdentity(nationalIdIdentity, licenseIdentity) ? {
          nationalIdFullName: nationalIdIdentity!.fullName!.trim(),
          nationalIdDateOfBirth: nationalIdIdentity!.dateOfBirth!.trim(),
          licenseFullName: licenseIdentity!.fullName!.trim(),
          licenseDateOfBirth: licenseIdentity!.dateOfBirth!.trim(),
        } : {}),
        vehicleImageUrl,
        vehiclePlateNumber: vehiclePlateNumber.trim() || undefined,
        vehicleType: vehicleType.trim() || undefined,
        vehicleBrand: vehicleBrand.trim() || undefined,
        vehicleMaxWeightKg: parseOptionalNumber(vehicleMaxWeightKg),
        vehicleBoxLengthCm: parseOptionalNumber(vehicleBoxLengthCm),
        vehicleBoxWidthCm: parseOptionalNumber(vehicleBoxWidthCm),
        vehicleBoxHeightCm: parseOptionalNumber(vehicleBoxHeightCm),
        vehicleInspectionExpiryDate: vehicleInspectionExpiryDate.trim() || undefined,
      }, accessToken);
  };

  /** Thử tải giấy tờ; lỗi thì hỏi tài xế "Thử lại" hay "Để sau". */
  const uploadDocumentsWithRetry = async (accessToken: string, driverId?: string): Promise<void> => {
    for (;;) {
      try {
        await uploadRegistrationDocuments(accessToken, driverId);
        return;
      } catch (error: unknown) {
        const detail = error instanceof Error ? error.message : String(error);
        console.warn('[RegisterScreen] Could not save registration documents:', detail);
        const retry = await new Promise<boolean>((resolve) => {
          Alert.alert(
            'Chưa tải được giấy tờ',
            `Tài khoản đã được tạo nhưng ảnh chân dung/CCCD/GPLX/đăng kiểm chưa lưu được.\n\n${detail}`,
            [
              { text: 'Để sau', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Thử lại', onPress: () => resolve(true) },
            ],
            { cancelable: false },
          );
        });
        if (!retry) return;
      }
    }
  };

  // fleet-service links current_vehicle_id off the back of the event the
  // document submission triggered (RabbitMQ), so it may not be visible yet.
  // Poll briefly, then push it into the store so the Profile screen reflects
  // the already-attached vehicle without requiring a fresh login.
  const refreshAttachedVehicle = async (userId: string, accessToken: string) => {
    try {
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
      console.warn('[RegisterScreen] Could not load the attached vehicle:', error);
    }
  };

  const isLastStep = currentStep === STEPS.length - 1;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}>
      <View style={styles.topBar}>
        <PressableScale style={styles.backButton} onPress={handleBack} disabled={isSubmitting}>
          <Ionicons name="arrow-back" size={20} color="#0056D2" />
          <Text style={styles.backText}>{currentStep === 0 ? 'Đăng nhập' : 'Quay lại'}</Text>
        </PressableScale>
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
          {currentStep === STEP.account && (
            <>
              <Field
                icon="call-outline"
                label="Số điện thoại"
                placeholder="09xxxxxxxx"
                value={phoneNumber}
                onChangeText={handlePhoneChange}
                keyboardType="phone-pad"
              />
              {isPhoneVerified ? (
                <View style={styles.verifiedRow}>
                  <Ionicons name="checkmark-circle" size={18} color="#059669" />
                  <Text style={styles.verifiedText}>Đã xác minh số điện thoại</Text>
                </View>
              ) : isOtpPending ? (
                <>
                  <Field
                    icon="keypad-outline"
                    label="Mã xác thực (OTP)"
                    placeholder="Nhập mã 6 chữ số"
                    value={otp}
                    onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="numeric"
                  />
                  <View style={styles.otpMetaRow}>
                    <Text style={styles.otpMetaText}>Mã đã gửi tới {otpSentTo}</Text>
                    <PressableScale onPress={sendRegistrationOtp} disabled={isSubmitting || resendIn > 0}>
                      <Text style={[styles.resendText, (isSubmitting || resendIn > 0) && styles.resendTextDisabled]}>
                        {resendIn > 0 ? `Gửi lại mã (${resendIn}s)` : 'Gửi lại mã'}
                      </Text>
                    </PressableScale>
                  </View>
                </>
              ) : (
                <Text style={styles.otpHint}>Chúng tôi sẽ gửi mã xác thực qua SMS để xác minh số điện thoại này.</Text>
              )}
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
            </>
          )}

          {currentStep === STEP.license && (
            <>
              <ScanCard
                title="Ảnh chân dung *"
                hint="Chụp ảnh khuôn mặt bằng camera trước, rõ mặt, không đeo kính râm/khẩu trang."
                doneHint="Đã chụp — chạm để chụp lại"
                photoUri={portraitUri}
                isScanning={false}
                onPress={handleTakePortrait}
              />
              <ScanCard
                title="Quét Giấy phép lái xe bằng AI"
                hint="Chụp hoặc chọn ảnh GPLX có sẵn để tự động điền họ tên, số GPLX và hạng bên dưới."
                photoUri={licensePhotoUri}
                isScanning={isScanningLicense}
                onPress={handleScanLicense}
              />
              <Field
                icon="person-outline"
                label="Họ và tên (theo GPLX)"
                placeholder={isScanningLicense ? 'Đang đọc từ GPLX...' : 'Tự điền sau khi chụp GPLX'}
                value={fullName}
                onChangeText={setFullName}
                // Họ tên lấy từ GPLX, không tự nhập. Chỉ mở sửa khi AI đã đọc ảnh
                // mà không ra tên, để tài xế không bị kẹt.
                editable={!!licensePhotoUri && !isScanningLicense && !isNameFromLicense}
              />
              <ScanCard
                title="Quét CCCD mặt trước bằng AI *"
                hint="Chụp mặt có ảnh chân dung để tự điền số CCCD bên dưới."
                photoUri={nationalIdFrontUri}
                isScanning={isScanningNationalId}
                onPress={handleScanNationalIdFront}
              />
              <ScanCard
                title="Ảnh CCCD mặt sau *"
                hint="Chụp mặt sau CCCD, rõ chữ, không bị loá."
                doneHint="Đã chụp — chạm để chụp lại"
                photoUri={nationalIdBackUri}
                isScanning={false}
                onPress={handlePickNationalIdBack}
              />
              <Field
                icon="card-outline"
                label="Số CCCD *"
                placeholder={isScanningNationalId ? 'Đang đọc từ CCCD...' : 'Tự điền sau khi chụp CCCD'}
                value={nationalId}
                onChangeText={(value) => setNationalId(value.replace(/\D/g, ''))}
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
              <Field
                icon="calendar-outline"
                label="Hạn GPLX *"
                placeholder={isScanningLicense ? 'Đang đọc từ GPLX...' : 'dd/mm/yyyy hoặc Không thời hạn'}
                value={licenseExpiryDate}
                onChangeText={setLicenseExpiryDate}
              />
            </>
          )}

          {currentStep === STEP.vehicle && (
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
                placeholder="Xe tải, xe van..."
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
                label="Hạn kiểm định *"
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


          <View style={styles.footerRow}>
            {currentStep > 0 && (
              <PressableScale
                style={[styles.secondaryButton, isSubmitting && styles.submitButtonDisabled]}
                onPress={handleBack}
                disabled={isSubmitting}>
                <Text style={styles.secondaryButtonText}>Quay lại</Text>
              </PressableScale>
            )}
            <PressableScale
              style={[styles.submitButton, isSubmitting && styles.submitButtonDisabled]}
              onPress={handleNext}
              disabled={isSubmitting}>
              {isSubmitting ? (
                submitStatus ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator color="#FFFFFF" />
                    <Text style={styles.submitText}>{submitStatus}</Text>
                  </View>
                ) : (
                  <ActivityIndicator color="#FFFFFF" />
                )
              ) : (
                <Text style={styles.submitText}>
                  {isLastStep
                    ? 'Tạo hồ sơ tài xế'
                    : currentStep === STEP.account && !isPhoneVerified
                      ? isOtpPending ? 'Xác nhận mã' : 'Gửi mã xác thực'
                      : 'TIẾP TỤC'}
                </Text>
              )}
            </PressableScale>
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
  editable?: boolean;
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
  editable = true,
}: FieldProps) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.inputWrapper, !editable && { backgroundColor: '#F1F5F9' }]}>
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
        editable={editable}
      />
    </View>
  </View>
);

interface ScanCardProps {
  title: string;
  hint: string;
  /** Dòng phụ sau khi đã có ảnh (mặc định cho thẻ có quét AI). */
  doneHint?: string;
  photoUri: string | null;
  isScanning: boolean;
  onPress: () => void;
}

const ScanCard = ({ title, hint, doneHint = 'Đã quét — chạm để chọn ảnh khác', photoUri, isScanning, onPress }: ScanCardProps) => (
  <PressableScale style={styles.scanCard} onPress={onPress} disabled={isScanning} activeOpacity={0.85}>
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
        {isScanning ? 'Đang đọc thông tin từ ảnh...' : photoUri ? doneHint : hint}
      </Text>
    </View>
    {isScanning ? (
      <ActivityIndicator color="#0056D2" />
    ) : (
      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
    )}
  </PressableScale>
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
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -6,
    marginBottom: 14,
  },
  verifiedText: {
    color: '#059669',
    fontSize: 12.5,
    fontWeight: '800',
  },
  otpMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -6,
    marginBottom: 14,
  },
  otpHint: {
    flexShrink: 1,
    marginTop: -6,
    marginBottom: 14,
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
  },
  otpMetaText: {
    flexShrink: 1,
    color: '#64748B',
    fontSize: 12,
  },
  resendText: {
    color: '#0056D2',
    fontSize: 12.5,
    fontWeight: '800',
  },
  resendTextDisabled: {
    color: '#94A3B8',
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
