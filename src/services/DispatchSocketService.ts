import { io, Socket } from 'socket.io-client';
import { CONFIG } from '../constants/config';
import { useAuthStore } from '../store/useAuthStore';
import { ManifestAddonOffer } from '../types';

type ManifestListener = (manifest: any) => void;
type AddonOfferListener = (offer: ManifestAddonOffer) => void;
type ConnectionListener = () => void;
type AccidentCheckRequiredPayload = { incidentId: string; deadline: string };
type AccidentCheckListener = (payload: AccidentCheckRequiredPayload) => void;

class DispatchSocketService {
  private socket: Socket | null = null;
  private isConnecting: boolean = false;
  private listeners: ManifestListener[] = [];
  private addonOfferListeners: AddonOfferListener[] = [];
  private addonOfferResolvedListeners: AddonOfferListener[] = [];
  private manifestUpdatedListeners: ManifestListener[] = [];
  private manifestResolvedListeners: ManifestListener[] = [];
  private connectedListeners: ConnectionListener[] = [];
  private accidentCheckListeners: AccidentCheckListener[] = [];

  connect(driverId: string, token?: string | null) {
    if (this.socket?.connected || this.isConnecting) return;
    
    this.isConnecting = true;
    console.log(`Connecting to Dispatch Socket at ${CONFIG.DISPATCH_SERVICE_URL}...`);
    
    // Pass driverId as query so gateway can map it
    this.socket = io(CONFIG.DISPATCH_SERVICE_URL, {
      path: CONFIG.DISPATCH_SOCKET_PATH,
      transports: ['websocket'],
      query: { driverId },
      auth: token ? { token } : undefined,
      // Tài xế phải tiếp tục nhận offer suốt ca: không bỏ cuộc sau vài lần rớt mạng.
      reconnectionAttempts: Infinity,
      reconnectionDelayMax: 10_000,
    });

    this.socket.on('connect', () => {
      this.isConnecting = false;
      console.log(`Connected to dispatch-service via WebSocket. Socket ID: ${this.socket?.id}`);
      // Sự kiện phát lúc mất kết nối không được phát lại; báo cho bên dùng để tự nạp lại offer.
      this.connectedListeners.forEach((listener) => listener());
      // ...kể cả driver.status.changed: đọc lại trạng thái để biết có bị tắt nhận chuyến không.
      void useAuthStore.getState().refreshDriverStatus();
    });

    this.socket.on('disconnect', (reason) => {
      this.isConnecting = false;
      console.log('Disconnected from dispatch-service:', reason);

      // Xem giải thích tương ứng trong LocationSocketService: server chỉ tự
      // ngắt kiểu này khi session bị thu hồi (đăng nhập ở thiết bị khác).
      if (reason === 'io server disconnect') {
        void useAuthStore.getState().forceLogoutSessionRevoked();
      }
    });

    this.socket.on('connect_error', (error) => {
      this.isConnecting = false;
      // console.error('Dispatch Socket Connection Error:', error.message);
    });

    this.socket.on('manifest.offered', (manifest) => {
      console.log('Received manifest.offered event!');
      this.listeners.forEach((listener) => listener(manifest));
    });

    this.socket.on('manifest.addon.offered', (offer: ManifestAddonOffer) => {
      console.log('Received manifest.addon.offered event!');
      this.addonOfferListeners.forEach((listener) => listener(offer));
    });

    const handleAddonResolved = (offer: ManifestAddonOffer) => {
      this.addonOfferResolvedListeners.forEach((listener) => listener(offer));
    };
    this.socket.on('manifest.addon.accepted', handleAddonResolved);
    this.socket.on('manifest.addon.rejected', handleAddonResolved);
    this.socket.on('manifest.addon.expired', handleAddonResolved);
    this.socket.on('manifest.addon.superseded', handleAddonResolved);

    // Offer chuyến đã có kết cục (nhận/từ chối/hết hạn ở phiên khác hoặc do server).
    this.socket.on('manifest.accepted', (manifest) => {
      this.manifestResolvedListeners.forEach((listener) => listener(manifest));
    });
    this.socket.on('manifest.rejected', (manifest) => {
      this.manifestResolvedListeners.forEach((listener) => listener(manifest));
    });

    this.socket.on('manifest.updated', (manifest) => {
      this.manifestUpdatedListeners.forEach((listener) => listener(manifest));
    });

    // fleet-service tự tắt nhận chuyến (mất GPS quá 60 s): không báo thì tài xế vẫn
    // thấy "đang nhận chuyến" trong khi điều phối đã bỏ qua họ.
    this.socket.on('driver.status.changed', (payload: { newStatus?: string; reason?: string }) => {
      if (payload?.newStatus === 'OFFLINE') {
        void useAuthStore.getState().markOfflineByServer(payload.reason);
      }
    });

    this.socket.on('accident.check_required', (payload: AccidentCheckRequiredPayload) => {
      console.log('Received accident.check_required event!');
      this.accidentCheckListeners.forEach((listener) => listener(payload));
    });
  }

  /** Socket đang nhận được sự kiện từ dispatcher (offer, đổi tuyến, ...). */
  isConnected(): boolean {
    return Boolean(this.socket?.connected);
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

  onManifestAddonOffered(listener: AddonOfferListener) {
    this.addonOfferListeners.push(listener);
    return () => {
      this.addonOfferListeners = this.addonOfferListeners.filter((item) => item !== listener);
    };
  }

  onManifestAddonResolved(listener: AddonOfferListener) {
    this.addonOfferResolvedListeners.push(listener);
    return () => {
      this.addonOfferResolvedListeners = this.addonOfferResolvedListeners.filter((item) => item !== listener);
    };
  }

  onManifestOfferResolved(listener: ManifestListener) {
    this.manifestResolvedListeners.push(listener);
    return () => {
      this.manifestResolvedListeners = this.manifestResolvedListeners.filter((item) => item !== listener);
    };
  }

  onConnected(listener: ConnectionListener) {
    this.connectedListeners.push(listener);
    return () => {
      this.connectedListeners = this.connectedListeners.filter((item) => item !== listener);
    };
  }

  onManifestUpdated(listener: ManifestListener) {
    this.manifestUpdatedListeners.push(listener);
    return () => {
      this.manifestUpdatedListeners = this.manifestUpdatedListeners.filter((item) => item !== listener);
    };
  }

  onAccidentCheckRequired(listener: AccidentCheckListener) {
    this.accidentCheckListeners.push(listener);
    return () => {
      this.accidentCheckListeners = this.accidentCheckListeners.filter((item) => item !== listener);
    };
  }
}

export const dispatchSocketService = new DispatchSocketService();
