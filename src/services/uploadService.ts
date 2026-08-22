import { API_CONFIG } from '@/constants/config';
import { Platform } from 'react-native';

export class UploadService {
  static async getPresignedUrl(fileName: string, contentType: string): Promise<{ uploadUrl: string; fileUrl: string }> {
    try {
      const response = await fetch(
        `${API_CONFIG.STORAGE_URL}/v1/upload/presigned-url?fileName=${encodeURIComponent(fileName)}&contentType=${encodeURIComponent(contentType)}`
      );
      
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
      // Create a structured file name
      const extension = uri.split('.').pop()?.toLowerCase() === 'png' ? 'png' : 'jpg';
      const timestamp = Date.now();
      const fileName = `evidence/orders/${orderId}/${type}_${timestamp}.${extension}`;
      const contentType = `image/${extension === 'jpg' ? 'jpeg' : extension}`;

      // 1. Get Presigned URL
      const { uploadUrl, fileUrl } = await this.getPresignedUrl(fileName, contentType);

      // 2. Fetch the local image file to get its Blob
      const fileResponse = await fetch(Platform.OS === 'ios' ? uri.replace('file://', '') : uri);
      const blob = await fileResponse.blob();

      // 3. Upload to S3 using PUT
      const uploadResponse = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: blob,
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload image to storage');
      }

      return fileUrl;
    } catch (error) {
      console.error('UploadService uploadImage error:', error);
      throw error;
    }
  }
}
