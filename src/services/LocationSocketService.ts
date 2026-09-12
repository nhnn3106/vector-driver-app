import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';

class LocationSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private hasWarnedAboutPendingConnection: boolean = false;
  private hasRetriedUnauthorizedConnection: boolean = false;

  /**
   * location-service xác thực ngay ở bước bắt tay: thiếu token là bị từ chối
   * kết nối, và toạ độ gửi lên phải khớp với tài xế trong token.
   */
  connect(token?: string | null, refreshAccessToken?: () => Promise<string | null>) {
    if (this.socket?.connected || this.isConnecting) return;

    if (!token) {
      console.warn('Không thể kết nối location socket vì thiếu access token.');
      return;
    }

    if (this.socket) {
      this.disconnect();
    }

    this.isConnecting = true;
    this.hasWarnedAboutPendingConnection = false;
    console.log(`Connecting to Location Socket at ${CONFIG.LOCATION_SERVICE_URL}...`);

    const socket = io(CONFIG.LOCATION_SERVICE_URL, {
      path: CONFIG.LOCATION_SOCKET_PATH,
      transports: ['websocket'],
      auth: { token },
      reconnectionAttempts: 5,
    });
    this.socket = socket;

    socket.on('connect', () => {
      if (this.socket !== socket) return;
      this.isConnecting = false;
      this.hasWarnedAboutPendingConnection = false;
      this.hasRetriedUnauthorizedConnection = false;
      console.log(`Connected to location-service via WebSocket. Socket ID: ${socket.id}`);
    });

    socket.on('disconnect', (reason) => {
      if (this.socket !== socket) return;
      this.isConnecting = false;
      console.log('Disconnected from location-service:', reason);

      // 'io server disconnect' = server chủ động gọi socket.disconnect(), thứ
      // duy nhất làm vậy trong hệ thống này là bị thu hồi session (đăng nhập
      // ở thiết bị khác) — xem location.gateway.ts. Khác với mất mạng/mất
      // sóng (transport close, ping timeout, ...) vốn tự thử kết nối lại.
      if (reason === 'io server disconnect') {
        void useAuthStore.getState().forceLogoutSessionRevoked();
      }
    });

    socket.on('connect_error', (error) => {
      if (this.socket !== socket) return;
      this.isConnecting = false;
      console.warn(`Location socket bị từ chối: ${error.message}`);

      const isUnauthorized = error.message === 'Unauthorized location socket connection.';
      if (!isUnauthorized || this.hasRetriedUnauthorizedConnection || !refreshAccessToken) return;

      this.hasRetriedUnauthorizedConnection = true;
      socket.disconnect();
      this.socket = null;
      // Refreshing updates the auth store. The tracking hook then reconnects
      // with the new token, avoiding parallel socket instances.
      void refreshAccessToken();
    });
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
      this.hasRetriedUnauthorizedConnection = false;
    }
  }

  emitLocation(driverId: string, latitude: number, longitude: number) {
    if (!this.socket?.connected) {
      if (!this.hasWarnedAboutPendingConnection) {
        console.warn('Location socket chưa kết nối. Tạm thời chưa gửi tọa độ.');
        this.hasWarnedAboutPendingConnection = true;
      }
      return;
    }
    
    console.log(`Emitting location for driver ${driverId}: [${latitude.toFixed(5)}, ${longitude.toFixed(5)}]`);
    this.socket.emit('updateLocation', {
      driverId,
      latitude,
      longitude,
    });
  }
}

export const locationSocketService = new LocationSocketService();
