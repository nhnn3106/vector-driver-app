import React, { useEffect, useState } from 'react';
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
import axios from 'axios';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  documentApi,
  DriverLicenseFields,
  isExpiredDocumentError,
  isWrongDocumentTypeError,
  NationalIdFields,
  VehicleRegistrationFields,
} from '../../api/documentApi';
import { storageApi } from '../../api/storageApi';
import { useAuthStore } from '../../store/useAuthStore';
import { persistPickedPhoto } from '../../utils/pickedPhoto';
import { documentExpiryProblem, expiredDocumentWarning } from '../../utils/documentExpiry';
import { hasFullIdentity, identityMismatch, ownerMismatchWarning, ScannedIdentity } from '../../utils/identityMatch';

const parseOptionalNumber = (value: string): number | undefined => {
  if (value.trim() === '') return undefined;
  const parsed = Number(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : undefined;
};

const errorMessage = (error: unknown, fallback: string) =>
  (axios.isAxiosError(error) && error.response?.data?.message) || (error instanceof Error && error.message) || fallback;

/**
 * Tài xế bị từ chối KYC (kể cả bị hệ thống thu hồi vì GPLX / đăng kiểm hết hạn) nộp
 * lại hồ sơ: chụp lại chân dung, CCCD, GPLX, giấy đăng kiểm và sửa thông tin sai.
 * Gửi xong hồ sơ quay về "chờ duyệt" (iam-service tự chuyển).
 */
export const ResubmitDocumentsScreen = ({ navigation }: any) => {
  const driver = useAuthStore((state) => state.driver);
  const vehicle = useAuthStore((state) => state.vehicle);
  const rejectReason = useAuthStore((state) => state.rejectReason);
  const refreshVerifyStatus = useAuthStore((state) => state.refreshVerifyStatus);

  const [portraitUri, setPortraitUri] = useState<string | null>(null);
  const [nationalIdFrontUri, setNationalIdFrontUri] = useState<string | null>(null);
  const [nationalIdBackUri, setNationalIdBackUri] = useState<string | null>(null);
  const [licensePhotoUri, setLicensePhotoUri] = useState<string | null>(null);
  const [vehiclePhotoUri, setVehiclePhotoUri] = useState<string | null>(null);
  const [scanning, setScanning] = useState<'nationalIdFront' | 'nationalIdBack' | 'license' | 'vehicle' | null>(null);

  const [fullName, setFullName] = useState(driver?.fullName ?? '');
  const [isNameFromLicense, setIsNameFromLicense] = useState(false);
  const [nationalIdIdentity, setNationalIdIdentity] = useState<ScannedIdentity | null>(null);
  const [licenseIdentity, setLicenseIdentity] = useState<ScannedIdentity | null>(null);
  const [nationalId, setNationalId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState(driver?.licenseNumber ?? '');
  const [licenseClass, setLicenseClass] = useState(driver?.licenseClass ?? '');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');

  const [plateNumber, setPlateNumber] = useState(vehicle?.plateNumber ?? '');
  const [maxWeightKg, setMaxWeightKg] = useState(vehicle?.maxWeight ? String(vehicle.maxWeight) : '');
  const [boxLengthCm, setBoxLengthCm] = useState(vehicle?.boxLength ? String(vehicle.boxLength) : '');
  const [boxWidthCm, setBoxWidthCm] = useState(vehicle?.boxWidth ? String(vehicle.boxWidth) : '');
  const [boxHeightCm, setBoxHeightCm] = useState(vehicle?.boxHeight ? String(vehicle.boxHeight) : '');
  const [inspectionExpiryDate, setInspectionExpiryDate] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [vehicleBrand, setVehicleBrand] = useState('');

  const [submitStatus, setSubmitStatus] = useState<string | null>(null);

  // Báo ngay khi CCCD và GPLX vừa quét không cùng một người (bước kiểm vẫn chặn khi bấm tiếp/gửi).
  useEffect(() => {
    const problem = identityMismatch(nationalIdIdentity, licenseIdentity);
    if (problem) Alert.alert('CCCD và GPLX không cùng một người', problem);
  }, [nationalIdIdentity, licenseIdentity]);

  const takePortrait = async () => {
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

  /** Mọi ô đều quét để kiểm đúng loại giấy tờ; mặt sau CCCD không có trường nào để điền. */
  const pickAndScan = (kind: 'nationalIdFront' | 'nationalIdBack' | 'license' | 'vehicle') => {
    const setPhoto = {
      nationalIdFront: setNationalIdFrontUri,
      nationalIdBack: setNationalIdBackUri,
      license: setLicensePhotoUri,
      vehicle: setVehiclePhotoUri,
    }[kind];
    const run = async (source: 'camera' | 'library') => {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Quyền truy cập', 'Vui lòng cấp quyền để chụp/chọn ảnh giấy tờ.');
        return;
      }
      const options = { mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, quality: 0.7 };
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]) return;

      const uri = await persistPickedPhoto(result.assets[0].uri);
      setPhoto(uri);
      setScanning(kind);
      try {
        if (kind === 'nationalIdFront') {
          const fields = await documentApi.scanDocument<NationalIdFields>('NATIONAL_ID', uri);
          if (fields.nationalId) setNationalId(fields.nationalId);
          setNationalIdIdentity({ fullName: fields.fullName, dateOfBirth: fields.dateOfBirth });
        } else if (kind === 'nationalIdBack') {
          await documentApi.scanDocument('NATIONAL_ID_BACK', uri);
        } else if (kind === 'license') {
          const fields = await documentApi.scanDocument<DriverLicenseFields>('DRIVER_LICENSE', uri);
          if (fields.fullName) setFullName(fields.fullName);
          setIsNameFromLicense(!!fields.fullName || isNameFromLicense);
          if (fields.licenseNumber) setLicenseNumber(fields.licenseNumber);
          if (fields.licenseClass) setLicenseClass(fields.licenseClass);
          if (fields.expiryDate) setLicenseExpiryDate(fields.expiryDate);
          setLicenseIdentity({ fullName: fields.fullName, dateOfBirth: fields.dateOfBirth });
        } else {
          const fields = await documentApi.scanDocument<VehicleRegistrationFields>('VEHICLE_REGISTRATION', uri);
          if (fields.plateNumber) setPlateNumber(fields.plateNumber);
          if (fields.vehicleType) setVehicleType(fields.vehicleType);
          if (fields.brand) setVehicleBrand(fields.brand);
          if (fields.maxWeightKg) setMaxWeightKg(String(fields.maxWeightKg));
          if (fields.boxLengthCm) setBoxLengthCm(String(fields.boxLengthCm));
          if (fields.boxWidthCm) setBoxWidthCm(String(fields.boxWidthCm));
          if (fields.boxHeightCm) setBoxHeightCm(String(fields.boxHeightCm));
          if (fields.inspectionExpiryDate) setInspectionExpiryDate(fields.inspectionExpiryDate);
          const ownerWarning = ownerMismatchWarning(fields.ownerName, licenseIdentity?.fullName ?? fullName);
          if (ownerWarning) Alert.alert('Chủ xe khác tài xế', ownerWarning);
          // Đăng kiểm hết hạn: vẫn tự điền và nhận hồ sơ, chỉ báo cho tài xế biết.
          const warning = expiredDocumentWarning(fields.inspectionExpiryDate, 'đăng kiểm');
          if (warning) Alert.alert('Giấy đăng kiểm đã hết hạn', warning);
        }
      } catch (error) {
        if (isWrongDocumentTypeError(error)) {
          // Ảnh không đúng loại giấy tờ của ô này: bỏ ảnh, không điền gì, báo cho người dùng.
          setPhoto(null);
          Alert.alert('Sai loại giấy tờ', errorMessage(error, 'Ảnh không đúng loại giấy tờ.'));
          return;
        }
        if (kind === 'nationalIdBack') return; // lỗi dịch vụ AI không chặn ảnh mặt sau
        if (isExpiredDocumentError(error)) {
          // Giấy đã hết hạn không nộp được: bỏ ảnh, không cho tự nhập thay.
          setPhoto(null);
          Alert.alert('Giấy tờ đã hết hạn', errorMessage(error, 'Giấy tờ trong ảnh đã hết hạn.'));
          return;
        }
        Alert.alert('Không tự điền được', `${errorMessage(error, 'Không đọc được thông tin từ ảnh.')} Bạn vẫn có thể tự nhập bên dưới.`);
      } finally {
        setScanning(null);
      }
    };
    Alert.alert('Thêm ảnh giấy tờ', 'Chọn nguồn ảnh', [
      { text: 'Chụp ảnh mới', onPress: () => void run('camera') },
      { text: 'Chọn từ thư viện', onPress: () => void run('library') },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const validate = (): boolean => {
    if (!portraitUri || !nationalIdFrontUri || !nationalIdBackUri || !licensePhotoUri || !vehiclePhotoUri) {
      Alert.alert('Thiếu ảnh', 'Vui lòng chụp đủ ảnh chân dung, CCCD hai mặt, GPLX và giấy đăng kiểm.');
      return false;
    }
    if (!fullName.trim() || !licenseNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Chưa có họ tên hoặc số GPLX. Vui lòng chụp lại GPLX rõ nét hơn.');
      return false;
    }
    const identityProblem = identityMismatch(nationalIdIdentity, licenseIdentity);
    if (identityProblem) {
      Alert.alert('CCCD và GPLX không cùng một người', identityProblem);
      return false;
    }
    if (nationalId.trim() && !/^\d{9,12}$/.test(nationalId.trim())) {
      Alert.alert('Số CCCD không hợp lệ', 'Số CCCD gồm 12 chữ số.');
      return false;
    }
    if (!plateNumber.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập biển số xe.');
      return false;
    }
    const weight = parseOptionalNumber(maxWeightKg);
    const dims = [boxLengthCm, boxWidthCm, boxHeightCm].map(parseOptionalNumber);
    if (!weight || weight <= 0 || dims.some((value) => !value || value <= 0)) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tải trọng và đủ kích thước thùng hàng.');
      return false;
    }
    const expiryProblem = documentExpiryProblem(licenseExpiryDate, 'GPLX', true)
      ?? documentExpiryProblem(inspectionExpiryDate, 'đăng kiểm', false, new Date(), false);
    if (expiryProblem) {
      Alert.alert('Hạn giấy tờ', expiryProblem);
      return false;
    }
    return true;
  };

  const submit = async () => {
    if (submitStatus || !validate()) return;
    try {
      setSubmitStatus('Đang tải ảnh lên...');
      const [portraitImageUrl, nationalIdFrontImageUrl, nationalIdBackImageUrl, licenseImageUrl, vehicleImageUrl] = await Promise.all([
        storageApi.uploadDriverDocument(portraitUri!, 'portrait', driver?.id),
        storageApi.uploadDriverDocument(nationalIdFrontUri!, 'national-id', driver?.id),
        storageApi.uploadDriverDocument(nationalIdBackUri!, 'national-id', driver?.id),
        storageApi.uploadDriverDocument(licensePhotoUri!, 'license', driver?.id),
        storageApi.uploadDriverDocument(vehiclePhotoUri!, 'vehicle-registration', driver?.id),
      ]);

      setSubmitStatus('Đang gửi hồ sơ...');
      await documentApi.submitDriverDocuments({
        fullName: fullName.trim(),
        nationalId: nationalId.trim() || undefined,
        licenseNumber: licenseNumber.trim(),
        licenseClass: licenseClass.trim() || undefined,
        portraitImageUrl,
        nationalIdFrontImageUrl,
        nationalIdBackImageUrl,
        licenseImageUrl,
        licenseExpiryDate: licenseExpiryDate.trim(),
        ...(hasFullIdentity(nationalIdIdentity, licenseIdentity) ? {
          nationalIdFullName: nationalIdIdentity!.fullName!.trim(),
          nationalIdDateOfBirth: nationalIdIdentity!.dateOfBirth!.trim(),
          licenseFullName: licenseIdentity!.fullName!.trim(),
          licenseDateOfBirth: licenseIdentity!.dateOfBirth!.trim(),
        } : {}),
        vehicleImageUrl,
        vehiclePlateNumber: plateNumber.trim(),
        vehicleType: vehicleType.trim() || undefined,
        vehicleBrand: vehicleBrand.trim() || undefined,
        vehicleMaxWeightKg: parseOptionalNumber(maxWeightKg),
        vehicleBoxLengthCm: parseOptionalNumber(boxLengthCm),
        vehicleBoxWidthCm: parseOptionalNumber(boxWidthCm),
        vehicleBoxHeightCm: parseOptionalNumber(boxHeightCm),
        vehicleInspectionExpiryDate: inspectionExpiryDate.trim(),
      });
      await refreshVerifyStatus();
      navigation.goBack();
      Alert.alert('Đã nộp lại hồ sơ', 'Hồ sơ của bạn đang chờ đội ngũ Vector xác minh lại.');
    } catch (error) {
      Alert.alert('Chưa nộp được hồ sơ', errorMessage(error, 'Vui lòng kiểm tra kết nối và thử lại.'));
    } finally {
      setSubmitStatus(null);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <PressableScale onPress={() => navigation.goBack()} style={styles.back} disabled={!!submitStatus}>
          <Ionicons name="chevron-back" size={20} color="#0056D2" />
          <Text style={styles.backText}>Quay lại</Text>
        </PressableScale>
        <Text style={styles.title}>Nộp lại hồ sơ</Text>
        {rejectReason ? (
          <View style={styles.reasonBox}>
            <Text style={styles.reasonLabel}>Lý do bị từ chối</Text>
            <Text style={styles.reasonText}>{rejectReason}</Text>
          </View>
        ) : null}

        <Text style={styles.section}>Ảnh chân dung</Text>
        <PhotoCard
          title="Ảnh chân dung *"
          hint="Chụp khuôn mặt bằng camera trước, rõ mặt, không đeo kính râm/khẩu trang."
          uri={portraitUri}
          onPress={takePortrait}
        />

        <Text style={styles.section}>Giấy phép lái xe</Text>
        <PhotoCard
          title="Ảnh GPLX (mặt trước) *"
          hint="AI tự điền họ tên, số và hạng GPLX."
          uri={licensePhotoUri}
          busy={scanning === 'license'}
          onPress={() => pickAndScan('license')}
        />
        <Input
          label="Họ và tên (theo GPLX)"
          value={fullName}
          onChangeText={setFullName}
          editable={!!licensePhotoUri && scanning !== 'license' && !isNameFromLicense}
        />
        <Input label="Số GPLX" value={licenseNumber} onChangeText={setLicenseNumber} autoCapitalize="characters" />
        <Input label="Hạng GPLX" value={licenseClass} onChangeText={setLicenseClass} autoCapitalize="characters" />
        <Input label="Hạn GPLX * (dd/MM/yyyy hoặc Không thời hạn)" value={licenseExpiryDate} onChangeText={setLicenseExpiryDate} />

        <Text style={styles.section}>Căn cước công dân</Text>
        <PhotoCard
          title="Ảnh CCCD mặt trước *"
          hint="AI tự điền số CCCD."
          uri={nationalIdFrontUri}
          busy={scanning === 'nationalIdFront'}
          onPress={() => pickAndScan('nationalIdFront')}
        />
        <PhotoCard
          title="Ảnh CCCD mặt sau *"
          hint="Chụp rõ chữ, không bị loá."
          uri={nationalIdBackUri}
          onPress={() => pickAndScan('nationalIdBack')}
        />
        <Input
          label="Số CCCD (để trống nếu không đổi)"
          value={nationalId}
          onChangeText={(value) => setNationalId(value.replace(/\D/g, ''))}
          keyboardType="numeric"
        />

        <Text style={styles.section}>Phương tiện</Text>
        <PhotoCard
          title="Ảnh giấy đăng kiểm *"
          hint="AI tự điền biển số, tải trọng, kích thước thùng."
          uri={vehiclePhotoUri}
          busy={scanning === 'vehicle'}
          onPress={() => pickAndScan('vehicle')}
        />
        <Input label="Biển số xe *" value={plateNumber} onChangeText={setPlateNumber} autoCapitalize="characters" />
        <Input label="Tải trọng hàng hoá (kg) *" value={maxWeightKg} onChangeText={setMaxWeightKg} keyboardType="numeric" />
        <View style={styles.row}>
          <View style={styles.rowItem}><Input label="Dài (cm)" value={boxLengthCm} onChangeText={setBoxLengthCm} keyboardType="numeric" /></View>
          <View style={styles.rowItem}><Input label="Rộng (cm)" value={boxWidthCm} onChangeText={setBoxWidthCm} keyboardType="numeric" /></View>
          <View style={styles.rowItem}><Input label="Cao (cm)" value={boxHeightCm} onChangeText={setBoxHeightCm} keyboardType="numeric" /></View>
        </View>
        <Input label="Hạn đăng kiểm * (dd/MM/yyyy)" value={inspectionExpiryDate} onChangeText={setInspectionExpiryDate} />

        <PressableScale
          style={[styles.submit, !!submitStatus && styles.submitDisabled]}
          onPress={submit}
          disabled={!!submitStatus}
          activeOpacity={0.85}
        >
          {submitStatus ? (
            <View style={styles.submitBusy}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.submitText}>{submitStatus}</Text>
            </View>
          ) : (
            <Text style={styles.submitText}>Gửi lại hồ sơ</Text>
          )}
        </PressableScale>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const PhotoCard = ({ title, hint, uri, busy = false, onPress }: {
  title: string; hint: string; uri: string | null; busy?: boolean; onPress: () => void;
}) => (
  <PressableScale style={styles.photoCard} onPress={onPress} disabled={busy} activeOpacity={0.85}>
    {uri ? <Image source={{ uri }} style={styles.thumb} /> : (
      <View style={styles.photoIcon}><Ionicons name="camera-outline" size={22} color="#0056D2" /></View>
    )}
    <View style={styles.photoText}>
      <Text style={styles.photoTitle}>{title}</Text>
      <Text style={styles.photoHint}>{busy ? 'Đang đọc thông tin từ ảnh...' : uri ? 'Đã chụp — chạm để chụp lại' : hint}</Text>
    </View>
    {busy ? <ActivityIndicator color="#0056D2" /> : <Ionicons name="chevron-forward" size={18} color="#94A3B8" />}
  </PressableScale>
);

const Input = ({ label, editable = true, ...props }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  editable?: boolean;
  keyboardType?: 'default' | 'numeric';
  autoCapitalize?: 'none' | 'characters' | 'words';
}) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={[styles.input, !editable && styles.inputReadOnly]}
      placeholderTextColor="#94A3B8"
      editable={editable}
      {...props}
    />
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FA' },
  scroll: { padding: 20, paddingTop: Platform.OS === 'ios' ? 54 : 24, paddingBottom: 40 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  backText: { color: '#0056D2', fontWeight: '700', fontSize: 14 },
  title: { fontSize: 24, fontWeight: '900', color: '#0F172A', marginBottom: 12 },
  reasonBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 8 },
  reasonLabel: { fontSize: 12, fontWeight: '800', color: '#B91C1C', marginBottom: 4 },
  reasonText: { fontSize: 14, color: '#7F1D1D', lineHeight: 20 },
  section: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 18, marginBottom: 10 },
  photoCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, marginBottom: 12, gap: 12 },
  photoIcon: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 52, height: 52, borderRadius: 12 },
  photoText: { flex: 1 },
  photoTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  photoHint: { fontSize: 12, color: '#64748B', marginTop: 2 },
  field: { marginBottom: 12 },
  label: { marginBottom: 6, color: '#475569', fontSize: 12, fontWeight: '800' },
  input: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#0F172A' },
  inputReadOnly: { backgroundColor: '#F1F5F9', color: '#334155' },
  row: { flexDirection: 'row', gap: 8 },
  rowItem: { flex: 1 },
  submit: { backgroundColor: '#0056D2', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  submitDisabled: { opacity: 0.7 },
  submitBusy: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', letterSpacing: 0.5 },
});
