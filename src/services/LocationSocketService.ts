import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';

type LocationBroadcast = { driverId: string; latitude: number; longitude: number };

class LocationSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private hasWarnedAboutPendingConnection: boolean = false;
  private hasRetriedUnauthorizedConnection: boolean = false;
  private watchedDriverId: string | null = null;
  private locationListener: ((data: LocationBroadcast) => void) | null = null;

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

      // socket.io rooms don't survive a reconnect (new handshake on the
      // server side), so an auto-reconnect after a network blip would
      // otherwise leave watchOwnLocation() silently deaf until something
      // calls it again.
      if (this.watchedDriverId) {
        socket.emit('watchDriver', { driverId: this.watchedDriverId });
      }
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
    this.unwatchOwnLocation();
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
      this.hasRetriedUnauthorizedConnection = false;
    }
  }

  /**
   * Dev-only counterpart to emitLocation(): thay vì gửi GPS thật lên, nghe
   * lại chính vị trí server đã ghi nhận cho tài xế này (location.gateway.ts
   * broadcast `driverLocation:${driverId}` sau mỗi 'updateLocation', kể cả
   * khi cú 'updateLocation' đó tới từ driver-simulator kéo-thả trên map thay
   * vì từ chính app này). Dùng khi CONFIG.DISABLE_DEVICE_LOCATION bật.
   */
  watchOwnLocation(driverId: string, onLocation: (loc: { latitude: number; longitude: number }) => void) {
    if (this.watchedDriverId === driverId && this.locationListener) return;
    this.unwatchOwnLocation();

    this.watchedDriverId = driverId;
    const listener = (data: LocationBroadcast) => {
      if (data.driverId !== driverId) return;
      onLocation({ latitude: data.latitude, longitude: data.longitude });
    };
    this.locationListener = listener;
    this.socket?.on(`driverLocation:${driverId}`, listener);
    if (this.socket?.connected) {
      this.socket.emit('watchDriver', { driverId });
    }
  }

  unwatchOwnLocation() {
    if (!this.watchedDriverId) return;
    if (this.locationListener) {
      this.socket?.off(`driverLocation:${this.watchedDriverId}`, this.locationListener);
    }
    if (this.socket?.connected) {
      this.socket.emit('unwatchDriver', { driverId: this.watchedDriverId });
    }
    this.watchedDriverId = null;
    this.locationListener = null;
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
