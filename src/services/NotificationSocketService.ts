import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';

type NotificationListener = (notification: any) => void;

/**
 * Kenh realtime thay the cho Expo push khi chay Expo Go: tu SDK 53, Expo Go
 * khong dang ky duoc push token tu xa (xem pushNotificationService.ts), nen
 * day la cach duy nhat de vi/thong bao cap nhat ngay khi app dang mo, khong
 * doi vong poll 20s. Ca hai cung ton tai song song vi push van can cho luc
 * app o nen/da tat (dev/production build).
 */
class NotificationSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private listeners: NotificationListener[] = [];

  connect(token?: string | null) {
    if (!token || this.socket?.connected || this.isConnecting) return;

    this.isConnecting = true;
    this.socket = io(CONFIG.NOTIFICATION_SERVICE_URL, {
      path: CONFIG.NOTIFICATION_SOCKET_PATH,
      transports: ['websocket'],
      auth: { token },
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => {
      this.isConnecting = false;
      console.log(`Connected to notification-service via WebSocket. Socket ID: ${this.socket?.id}`);
    });

    this.socket.on('disconnect', () => {
      this.isConnecting = false;
    });

    this.socket.on('connect_error', () => {
      this.isConnecting = false;
    });

    this.socket.on('notification.created', (notification: any) => {
      this.listeners.forEach((listener) => listener(notification));
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
    }
  }

  onNotification(listener: NotificationListener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
}

export const notificationSocketService = new NotificationSocketService();
