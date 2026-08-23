// Bạn cần thay đổi IP này thành IP LAN của máy tính chạy server nếu test trên thiết bị thật (Expo Go)
// Có thể tạo file .env trong thư mục gốc và khai báo EXPO_PUBLIC_LOCATION_SERVICE_URL
const DEFAULT_HOST = process.env.EXPO_PUBLIC_HOST_IP || '192.168.2.8'; 

export const API_CONFIG = {
  GATEWAY_URL: process.env.GATEWAY_URL || `http://${DEFAULT_HOST}:8080`,
  IAM_URL: process.env.IAM_SERVICE_URL || `http://${DEFAULT_HOST}:8081`,
  FLEET_URL: process.env.FLEET_SERVICE_URL || `http://${DEFAULT_HOST}:8082`,
  ORDER_URL: process.env.ORDER_SERVICE_URL || `http://${DEFAULT_HOST}:8083`,
  LOCATION_URL: process.env.LOCATION_SERVICE_URL || `http://${DEFAULT_HOST}:8085`,
  DISPATCHER_URL: process.env.DISPATCHER_SERVICE_URL || `http://${DEFAULT_HOST}:8086`,
  STORAGE_URL: process.env.STORAGE_SERVICE_URL || `http://${DEFAULT_HOST}:8088`,
  AI_ROUTING_URL: process.env.AI_ROUTING_SERVICE_URL || `http://${DEFAULT_HOST}:8087`,
  PAYMENT_URL: process.env.PAYMENT_SERVICE_URL || `http://${DEFAULT_HOST}:8084`,
  SOCKET_LOCATION_URL: process.env.LOCATION_SERVICE_URL || `http://${DEFAULT_HOST}:8085`,
};

export const CONFIG = {
  LOCATION_SERVICE_URL: process.env.LOCATION_SERVICE_URL || `http://${DEFAULT_HOST}:8085`,
  DISPATCH_SERVICE_URL: process.env.DISPATCHER_SERVICE_URL || `http://${DEFAULT_HOST}:8086`,
  API_BASE_URL: process.env.IAM_SERVICE_URL ? process.env.IAM_SERVICE_URL.replace(/:8081$/, '') : `http://${DEFAULT_HOST}`,
};
