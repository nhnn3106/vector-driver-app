import { Platform } from 'react-native';

const defaultGatewayUrl =
  Platform.OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080';

const configuredGatewayUrl = process.env.EXPO_PUBLIC_API_GATEWAY_URL?.trim();
const gatewayUrl = (configuredGatewayUrl || defaultGatewayUrl).replace(/\/$/, '');

export const API_CONFIG = {
  GATEWAY_URL: gatewayUrl,
  IS_GATEWAY_CONFIGURED: Boolean(configuredGatewayUrl),
} as const;

export const CONFIG = {
  LOCATION_SERVICE_URL: gatewayUrl,
  DISPATCH_SERVICE_URL: gatewayUrl,
  NOTIFICATION_SERVICE_URL: gatewayUrl,
  CHAT_SERVICE_URL: gatewayUrl,
  LOCATION_SOCKET_PATH: '/location/socket.io',
  DISPATCH_SOCKET_PATH: '/dispatch/socket.io',
  // api-gateway rewrite '^/notification/socket\.io' -> '/notification-socket.io'
  // trước khi tới notification-service (xem proxy.middleware.ts).
  NOTIFICATION_SOCKET_PATH: '/notification/socket.io',
  // chat-service tự mount socket.io ở /chat-socket.io, gateway chuyển nguyên path.
  CHAT_SOCKET_PATH: '/chat-socket.io',
  MAPBOX_ACCESS_TOKEN: process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ?? '',
  // Test "nhận cuốc xe" bằng driver-simulator (kéo-thả vị trí trên map) thay
  // vì đi GPS thật ngoài đường: đổi true/false rồi lưu file là chuyển chế độ
  // (Fast Refresh tự áp dụng, không cần sửa .env hay khởi động lại Metro).
  // __DEV__ chặn cứng để giá trị true không bao giờ lọt vào bản release cho
  // khách hàng thật dù quên đổi lại trước khi build.
  // APK test (EAS profile `preview`, là bản release nên __DEV__ = false) bật
  // bằng EXPO_PUBLIC_SIMULATED_LOCATION=true trong environment `preview` trên
  // EAS — KHÔNG đặt cho `production`. Biến được nhúng lúc build: đổi phải build lại.
  DISABLE_DEVICE_LOCATION:
    (__DEV__ && true) || process.env.EXPO_PUBLIC_SIMULATED_LOCATION?.trim() === 'true',
} as const;
