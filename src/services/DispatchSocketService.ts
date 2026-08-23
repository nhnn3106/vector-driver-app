import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';

type ManifestListener = (manifest: any) => void;

class DispatchSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private listeners: ManifestListener[] = [];

  connect(driverId: string) {
    if (this.socket?.connected || this.isConnecting) return;
    
    this.isConnecting = true;
    console.log(`Connecting to Dispatch Socket at ${CONFIG.DISPATCH_SERVICE_URL}...`);
    
    // Pass driverId as query so gateway can map it
    this.socket = io(CONFIG.DISPATCH_SERVICE_URL, {
      transports: ['websocket'],
      query: { driverId },
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => {
      this.isConnecting = false;
      console.log(`Connected to dispatch-service via WebSocket. Socket ID: ${this.socket?.id}`);
    });

    this.socket.on('disconnect', () => {
      this.isConnecting = false;
      console.log('Disconnected from dispatch-service');
    });

    this.socket.on('connect_error', (error) => {
      this.isConnecting = false;
      // console.error('Dispatch Socket Connection Error:', error.message);
    });

    this.socket.on('manifest.offered', (manifest) => {
      console.log('Received manifest.offered event!');
      this.listeners.forEach((listener) => listener(manifest));
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnecting = false;
    }
  }

  onManifestOffered(listener: ManifestListener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
}

export const dispatchSocketService = new DispatchSocketService();
