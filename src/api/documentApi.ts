import { Platform } from 'react-native';
import { apiClient } from './client';

export type DocumentType = 'NATIONAL_ID' | 'NATIONAL_ID_BACK' | 'DRIVER_LICENSE' | 'VEHICLE_REGISTRATION';

export interface NationalIdFields {
  nationalId: string;
  fullName: string;
  dateOfBirth: string;
}

export interface DriverLicenseFields {
  fullName: string;
  dateOfBirth: string;
  licenseNumber: string;
  licenseClass: string;
  issueDate: string;
  expiryDate: string;
}

export interface VehicleRegistrationFields {
  plateNumber: string;
  vehicleType: string;
  brand: string;
  maxWeightKg: number | null;
  boxLengthCm: number | null;
  boxWidthCm: number | null;
  boxHeightCm: number | null;
  inspectionExpiryDate: string;
  ownerName: string;
}

const guessMimeType = (uri: string): string => {
  if (uri.endsWith('.png')) return 'image/png';
  if (uri.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
};

export interface DriverVehicleDocumentSubmission {
  /** Chỉ gửi khi nộp lại hồ sơ bị từ chối (sửa thông tin sai). */
  fullName?: string;
  nationalId?: string;
  licenseNumber?: string;
  licenseClass?: string;
  /** Họ tên + ngày sinh đọc được trên CCCD và GPLX: iam-service kiểm là của cùng một người. */
  nationalIdFullName?: string;
  nationalIdDateOfBirth?: string;
  licenseFullName?: string;
  licenseDateOfBirth?: string;
  /** Ảnh chân dung (selfie) — thành ảnh đại diện của tài xế. */
  portraitImageUrl?: string;
  /** Ảnh CCCD hai mặt — admin đối chiếu số CCCD khi duyệt KYC. */
  nationalIdFrontImageUrl?: string;
  nationalIdBackImageUrl?: string;
  licenseImageUrl?: string;
  /** Hạn GPLX dd/MM/yyyy hoặc "Không thời hạn". */
  licenseExpiryDate?: string;
  vehicleImageUrl?: string;
  vehiclePlateNumber?: string;
  vehicleType?: string;
  vehicleBrand?: string;
  vehicleMaxWeightKg?: number;
  vehicleBoxLengthCm?: number;
  vehicleBoxWidthCm?: number;
  vehicleBoxHeightCm?: number;
  vehicleInspectionExpiryDate?: string;
}

export const documentApi = {
  /**
   * Sends a photo of a CCCD, driver's license or vehicle inspection
   * certificate to iam-service, which reads it with Gemini (Google AI Studio)
   * and returns structured fields to pre-fill the registration form. Used only
   * by the driver-app registration flow — the extracted data is a starting
   * point the driver can still edit, not an authoritative source. A license or
   * inspection certificate that has already expired comes back as HTTP 422
   * (see isExpiredDocumentError).
   */
  scanDocument: async <T extends NationalIdFields | DriverLicenseFields | VehicleRegistrationFields>(
    documentType: DocumentType,
    imageUri: string,
  ): Promise<T> => {
    const mimeType = guessMimeType(imageUri);
    const fileUri = Platform.OS === 'ios' ? imageUri.replace('file://', '') : imageUri;

    const formData = new FormData();
    formData.append('documentType', documentType);
    formData.append('file', {
      uri: fileUri,
      type: mimeType,
      name: `${documentType.toLowerCase()}_${Date.now()}.jpg`,
    } as any);

    const res = await apiClient.post('/v1/documents/scan', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Gemini có lúc mất 40-50s để đọc xong 1 ảnh giấy tờ; 30s cũ hay bị
      // timeout ngay khi backend vẫn đang xử lý bình thường.
      timeout: 60000,
    });
    return res.data?.data || res.data;
  },

  /**
   * Finalizes the driver's registration documents once both photos have a
   * permanent storage-service URL. Requires the driver to be logged in.
   */
  submitDriverDocuments: async (submission: DriverVehicleDocumentSubmission, accessToken?: string): Promise<void> => {
    await apiClient.post('/v1/drivers/me/documents', submission,
      accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined);
  },
};

export { isExpiredDocumentError, isWrongDocumentTypeError } from '../utils/documentScanError';
