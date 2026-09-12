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
  LOCATION_SOCKET_PATH: '/location/socket.io',
  DISPATCH_SOCKET_PATH: '/dispatch/socket.io',
  // api-gateway rewrite '^/notification/socket\.io' -> '/notification-socket.io'
  // trước khi tới notification-service (xem proxy.middleware.ts).
  NOTIFICATION_SOCKET_PATH: '/notification/socket.io',
  MAPBOX_ACCESS_TOKEN: process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ?? '',
  // Chỉ dùng khi test "nhận cuốc xe" bằng driver-simulator (kéo-thả vị trí)
  // thay vì GPS thật. __DEV__ chặn cứng để cờ này không bao giờ lọt vào bản
  // release build cho khách hàng thật, dù ai đó lỡ set biến môi trường.
  DISABLE_DEVICE_LOCATION:
    __DEV__ && process.env.EXPO_PUBLIC_DISABLE_DEVICE_LOCATION === 'true',
} as const;
