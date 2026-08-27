import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';

class LocationSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;

  /**
   * location-service xác thực ngay ở bước bắt tay: thiếu token là bị từ chối
   * kết nối, và toạ độ gửi lên phải khớp với tài xế trong token.
   */
  connect(token?: string | null) {
    if (this.socket?.connected || this.isConnecting) return;

    this.isConnecting = true;
    console.log(`Connecting to Location Socket at ${CONFIG.LOCATION_SERVICE_URL}...`);

    this.socket = io(CONFIG.LOCATION_SERVICE_URL, {
      path: CONFIG.LOCATION_SOCKET_PATH,
      transports: ['websocket'],
      auth: token ? { token } : undefined,
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => {
      this.isConnecting = false;
      console.log(`Connected to location-service via WebSocket. Socket ID: ${this.socket?.id}`);
    });

    this.socket.on('disconnect', () => {
      this.isConnecting = false;
      console.log('Disconnected from location-service');
    });

    this.socket.on('connect_error', (error) => {
      this.isConnecting = false;
      console.warn(`Location socket bị từ chối: ${error.message}`);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
    }
  }

  emitLocation(driverId: string, latitude: number, longitude: number) {
    if (!this.socket) {
      console.warn('Socket not initialized. Cannot emit location.');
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
