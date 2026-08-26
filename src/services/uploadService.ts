import { API_CONFIG } from '@/constants/config';
import { Platform } from 'react-native';
import { useAuthStore } from '@/store/useAuthStore';

export class UploadService {
  static async getPresignedUrl(endpoint: string, fileName: string, contentType: string, driverId?: string): Promise<{ uploadUrl: string; fileUrl: string }> {
    try {
      const gatewayEndpoint = endpoint.startsWith('/api/') ? endpoint : `/api${endpoint}`;
      let url = `${API_CONFIG.GATEWAY_URL}${gatewayEndpoint}?fileName=${encodeURIComponent(fileName)}&contentType=${encodeURIComponent(contentType)}`;
      if (driverId) {
        url += `&driverId=${encodeURIComponent(driverId)}`;
      }
      
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error('Failed to get presigned URL');
      }

      return await response.json();
    } catch (error) {
      console.error('UploadService getPresignedUrl error:', error);
      throw error;
    }
  }

  static async uploadImage(uri: string, orderId: string, type: 'pickup' | 'delivery'): Promise<string> {
    try {
      // Get driver ID from the auth store
      const driverId = useAuthStore.getState().driver?.id;
      
      // Create a structured file name
      const extension = uri.split('.').pop()?.toLowerCase() === 'png' ? 'png' : 'jpg';
      const timestamp = Date.now();
      const fileName = `orders/${orderId}/${type}_${timestamp}.${extension}`;
      const contentType = `image/${extension === 'jpg' ? 'jpeg' : extension}`;

      // Determine the specific endpoint based on upload type
      const endpoint = type === 'pickup' 
        ? '/v1/upload/driver/evidence/pickup/presigned-url' 
        : '/v1/upload/driver/evidence/delivery/presigned-url';

      // 1. Get Presigned URL
      const { uploadUrl, fileUrl } = await this.getPresignedUrl(endpoint, fileName, contentType, driverId);

      // 2. Fetch the local image file and upload to S3
      // Using XMLHttpRequest as it handles React Native file URIs more reliably than fetch with Blob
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
        xhr.setRequestHeader('Content-Type', contentType);
        
        // Format URI for RN XMLHttpRequest
        const fileUri = Platform.OS === 'ios' ? uri.replace('file://', '') : uri;
        
        // Pass object with uri which React Native's XHR polyfill handles specially for file uploads
        xhr.send({ uri: fileUri, type: contentType, name: fileName } as any);
      });

      return fileUrl;
    } catch (error) {
      console.error('UploadService uploadImage error:', error);
      throw error;
    }
  }
}
