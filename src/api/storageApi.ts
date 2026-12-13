import { API_CONFIG } from '../constants/config';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { useAuthStore } from '../store/useAuthStore';
import { assertPhotoAvailable } from '../utils/pickedPhoto';
import { apiClient } from './client';
import type { CaptureMeta } from '../utils/evidenceStamp';

export const storageApi = {
  /**
   * Nhờ storage-service đóng dấu (giờ, toạ độ, địa chỉ, mã đơn-kiện, tài xế,
   * biển số) lên ảnh gốc vừa PUT. Trả URL ảnh đã đóng dấu để gửi kèm khi hoàn
   * tất điểm dừng. Gọi lại với cùng ảnh thì server trả lại đúng URL cũ.
   */
  stampEvidence: async (params: {
    fileUrl: string;
    manifestId: string;
    stopId: string;
    capture?: CaptureMeta;
    failedDelivery?: boolean;
  }): Promise<string> => {
    const response = await apiClient.post('/api/v1/upload/driver/evidence/stamp', {
      fileUrl: params.fileUrl,
      manifestId: params.manifestId,
      stopId: params.stopId,
      capturedAt: params.capture?.capturedAt,
      latitude: params.capture?.latitude,
      longitude: params.capture?.longitude,
      outcome: params.failedDelivery ? 'FAILED' : undefined,
    }, { timeout: 40000 });
    const stamped = response.data?.fileUrl;
    if (typeof stamped !== 'string' || !stamped) {
      throw new Error('Máy chủ không trả ảnh đã đóng dấu.');
    }
    return stamped;
  },

  uploadImage: async (uri: string, filename?: string, stopType: 'PICKUP' | 'DELIVERY' | 'RETURN' = 'DELIVERY', operationId?: string): Promise<string> => {
    try {
      // Fail early with a clear message if the picked photo was purged from the cache.
      assertPhotoAvailable(uri);
      const driverId = useAuthStore.getState().driver?.id;
      const fileType = uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
      const name = filename || `evidence_${Date.now()}.jpg`;

      // 1. Lấy presigned URL từ backend
      // Storage has pickup and delivery evidence buckets. A return handover
      // uses the delivery-proof bucket while remaining a RETURN operational stop.
      const evidenceType = stopType === 'RETURN' ? 'delivery' : stopType.toLowerCase();
      let endpointUrl = `${API_CONFIG.GATEWAY_URL}/api/v1/upload/driver/evidence/${evidenceType}/presigned-url?fileName=${encodeURIComponent(name)}&contentType=${encodeURIComponent(fileType)}`;
      if (driverId) {
        endpointUrl += `&driverId=${encodeURIComponent(driverId)}`;
      }
      // A stable operation ID makes repeated presigns target one S3 object if
      // the app crashes between PUT success and persisting uploadedEvidenceUrl.
      if (operationId) endpointUrl += `&operationId=${encodeURIComponent(operationId)}`;
      
      // storage-service đã bật xác thực; bước xin presigned URL phải kèm token.
      // Bước PUT sau đó đi thẳng lên S3 bằng chữ ký trong URL nên không cần token.
      const token = await AsyncStorage.getItem('driver_token');
      const presignedRes = await fetch(endpointUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!presignedRes.ok) {
        const body = await presignedRes.text().catch(() => '');
        const error = new Error(`Evidence presign failed (${presignedRes.status}).`) as Error & {
          httpStatus: number; serverResponse: string;
        };
        error.httpStatus = presignedRes.status;
        error.serverResponse = body.slice(0, 500);
        throw error;
      }
      const { uploadUrl, fileUrl } = await presignedRes.json();

      // 2. Upload ảnh bằng XHR để đảm bảo tương thích RN
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onreadystatechange = function () {
          if (xhr.readyState === 4) {
            if (xhr.status === 200 || xhr.status === 204) {
              resolve();
            } else {
              const error = new Error('Failed to upload image to storage, status: ' + xhr.status) as Error & {
                httpStatus: number; serverResponse: string;
              };
              error.httpStatus = xhr.status;
              error.serverResponse = typeof xhr.responseText === 'string' ? xhr.responseText.slice(0, 500) : '';
              reject(error);
            }
          }
        };
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('Content-Type', fileType);
        
        const fileUri = Platform.OS === 'ios' ? uri.replace('file://', '') : uri;
        xhr.send({ uri: fileUri, type: fileType, name } as any);
      });

      return fileUrl;
    } catch (e: any) {
      console.error('[storageApi] Upload failed:', e.message);
      throw e;
    }
  },

  /** Uploads an incident-scene photo taken from ReportIncidentScreen. */
  uploadIncidentEvidence: async (uri: string, filename?: string): Promise<string> => {
    assertPhotoAvailable(uri);
    const driverId = useAuthStore.getState().driver?.id;
    const fileType = uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const name = filename || `incident_${Date.now()}.jpg`;

    let endpointUrl = `${API_CONFIG.GATEWAY_URL}/api/v1/upload/driver/incident/presigned-url?fileName=${encodeURIComponent(name)}&contentType=${encodeURIComponent(fileType)}`;
    if (driverId) {
      endpointUrl += `&driverId=${encodeURIComponent(driverId)}`;
    }

    const token = await AsyncStorage.getItem('driver_token');
    const presignedRes = await fetch(endpointUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!presignedRes.ok) {
      throw new Error('Failed to get presigned URL');
    }
    const { uploadUrl, fileUrl } = await presignedRes.json();

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (xhr.status === 200 || xhr.status === 204) {
            resolve();
          } else {
            reject(new Error('Failed to upload image to storage, status: ' + xhr.status));
          }
        }
      };
      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', fileType);

      const fileUri = Platform.OS === 'ios' ? uri.replace('file://', '') : uri;
      xhr.send({ uri: fileUri, type: fileType, name } as any);
    });

    return fileUrl;
  },

  /**
   * Uploads a driver's portrait, CCCD, license or vehicle inspection certificate photo,
   * captured during registration, once the driver has a real access token
   * (storage-service requires auth; registration itself runs before login).
   */
  uploadDriverDocument: async (
    uri: string,
    documentType: 'portrait' | 'national-id' | 'license' | 'vehicle-registration',
    driverId?: string,
    /** Token vừa nhận khi đăng ký — lúc này chưa login() nên AsyncStorage chưa có token. */
    accessToken?: string,
  ): Promise<string> => {
    // Báo lỗi rõ ràng nếu ảnh đã bị hệ thống dọn khỏi bộ nhớ tạm.
    assertPhotoAvailable(uri);
    const fileType = uri.endsWith('.png') ? 'image/png' : 'image/jpeg';
    const name = `${documentType}_${Date.now()}.jpg`;

    let endpointUrl = `${API_CONFIG.GATEWAY_URL}/api/v1/upload/driver/${documentType}/presigned-url?fileName=${encodeURIComponent(name)}&contentType=${encodeURIComponent(fileType)}`;
    if (driverId) {
      endpointUrl += `&driverId=${encodeURIComponent(driverId)}`;
    }

    const token = accessToken ?? await AsyncStorage.getItem('driver_token');
    const presignedRes = await fetch(endpointUrl, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!presignedRes.ok) {
      const body = await presignedRes.text().catch(() => '');
      throw new Error(`Không xin được đường dẫn tải ảnh ${documentType} (HTTP ${presignedRes.status}) ${body.slice(0, 200)}`);
    }
    const { uploadUrl, fileUrl } = await presignedRes.json();

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.onreadystatechange = function () {
        if (xhr.readyState === 4) {
          if (xhr.status === 200 || xhr.status === 204) {
            resolve();
          } else {
            const detail = typeof xhr.responseText === 'string' ? xhr.responseText.slice(0, 200) : '';
            reject(new Error(`Không tải được ảnh ${documentType} lên S3 (HTTP ${xhr.status}) ${detail}`));
          }
        }
      };
      xhr.onerror = () => reject(new Error(`Lỗi mạng khi tải ảnh ${documentType} lên S3`));
      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', fileType);

      const fileUri = Platform.OS === 'ios' ? uri.replace('file://', '') : uri;
      xhr.send({ uri: fileUri, type: fileType, name } as any);
    });

    return fileUrl;
  },
};
