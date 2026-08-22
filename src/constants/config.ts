// Bạn cần thay đổi IP này thành IP LAN của máy tính chạy server nếu test trên thiết bị thật (Expo Go)
// Có thể tạo file .env trong thư mục gốc và khai báo EXPO_PUBLIC_LOCATION_SERVICE_URL
const LOCAL_IP = '192.168.1.100'; 

export const CONFIG = {
  LOCATION_SERVICE_URL: process.env.EXPO_PUBLIC_LOCATION_SERVICE_URL || `ws://${LOCAL_IP}:8085`,
  DISPATCH_SERVICE_URL: process.env.EXPO_PUBLIC_DISPATCH_SERVICE_URL || `ws://${LOCAL_IP}:8081`,
  API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || `http://${LOCAL_IP}`,
};
