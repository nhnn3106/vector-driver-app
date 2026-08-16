import { Platform } from 'react-native';

// Base API URL configuration
// API Gateway is on 8080, Direct Dispatcher on 8086, Fleet on 8082, Location on 8085
const DEFAULT_HOST = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';

export const API_CONFIG = {
  GATEWAY_URL: `http://${DEFAULT_HOST}:8080`,
  IAM_URL: `http://${DEFAULT_HOST}:8081`,
  FLEET_URL: `http://${DEFAULT_HOST}:8082`,
  ORDER_URL: `http://${DEFAULT_HOST}:8083`,
  LOCATION_URL: `http://${DEFAULT_HOST}:8085`,
  DISPATCHER_URL: `http://${DEFAULT_HOST}:8086`,
  STORAGE_URL: `http://${DEFAULT_HOST}:8088`,
  SOCKET_LOCATION_URL: `http://${DEFAULT_HOST}:8085`,
};
