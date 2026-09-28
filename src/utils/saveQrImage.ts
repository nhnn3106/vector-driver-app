import { Alert, Linking } from 'react-native';
import { File, Paths } from 'expo-file-system';

type MediaLibraryModule = typeof import('expo-media-library');

/**
 * Chỉ nạp expo-media-library lúc bấm lưu: module native của nó ném lỗi ngay khi
 * import nếu bản app đang cài được build trước khi thêm thư viện, và import ở
 * đầu file thì cả app sập lúc khởi động chỉ vì một nút lưu ảnh.
 */
function loadMediaLibrary(): MediaLibraryModule | null {
  try {
    return require('expo-media-library') as MediaLibraryModule;
  } catch (error) {
    console.warn('expo-media-library native module unavailable:', error);
    return null;
  }
}

/**
 * Tải ảnh QR (URL VietQR từ payment-service) về thư viện ảnh của máy, để tài
 * xế mở app ngân hàng trên chính điện thoại này và "quét từ ảnh" thay vì phải
 * chụp màn hình. Trả về true khi đã lưu xong; mọi lỗi đều được báo bằng Alert.
 */
export const saveQrImageToLibrary = async (qrImageUrl: string, name: string): Promise<boolean> => {
  const MediaLibrary = loadMediaLibrary();
  if (!MediaLibrary) {
    Alert.alert(
      'Chưa lưu được mã QR',
      'Phiên bản ứng dụng đang cài chưa hỗ trợ lưu ảnh. Vui lòng cập nhật ứng dụng lên bản mới nhất.',
    );
    return false;
  }

  // Chỉ cần quyền ghi (không đọc thư viện ảnh của tài xế).
  const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
  if (!permission.granted) {
    Alert.alert(
      'Chưa có quyền lưu ảnh',
      'Vui lòng cho phép ứng dụng lưu ảnh vào thư viện để tải mã QR.',
      permission.canAskAgain
        ? [{ text: 'Đóng' }]
        : [{ text: 'Đóng' }, { text: 'Mở Cài đặt', onPress: () => void Linking.openSettings() }],
    );
    return false;
  }

  const safeName = name.replace(/[^A-Za-z0-9_-]/g, '_');
  const target = new File(Paths.cache, `qr_${safeName}_${Date.now()}.png`);
  try {
    const downloaded = await File.downloadFileAsync(qrImageUrl, target, { idempotent: true });
    await MediaLibrary.Asset.create(downloaded.uri);
    Alert.alert('Đã lưu mã QR', 'Ảnh mã QR đã được lưu vào thư viện ảnh. Mở app ngân hàng và chọn quét mã từ ảnh.');
    return true;
  } catch (error: any) {
    console.warn('Could not save QR image:', error);
    Alert.alert('Không lưu được mã QR', 'Vui lòng kiểm tra kết nối mạng rồi thử lại.');
    return false;
  } finally {
    try {
      if (target.exists) target.delete();
    } catch {
      // Ảnh tạm trong cache, hệ thống sẽ tự dọn.
    }
  }
};
