import type { RejectionReasonInput } from '../types/rejectionReason';
import { create } from 'zustand';
import { Manifest, ManifestAddonOffer, ManifestStop } from '../types';
import { manifestApi } from '../api/manifestApi';
import { useAuthStore } from './useAuthStore';
import { useWalletStore } from './useWalletStore';
import { computeRouteChange } from '../utils/routeDiff';
import * as Network from 'expo-network';

/**
 * Nhận đơn / kết thúc một chặng đều kéo theo bút toán ví ở phía backend
 * (giữ ký quỹ tiền hàng, hoàn ký quỹ, ghi cước) nhưng qua nhiều chặng bất
 * đồng bộ nên không có ngay trong response. Bật dò ví để WalletWidget chạy
 * hoạt ảnh +/- ngay khi tiền thực sự chuyển, thay vì đợi vòng poll 20s.
 */
function watchWalletAfterOrderChange() {
  const driver = useAuthStore.getState().driver;
  const userId = driver?.userId || driver?.id;
  if (userId) useWalletStore.getState().watchWalletChange(userId);
}

/**
 * A manifest has one operational stop at a time.  Do not select the next
 * PENDING stop ahead of a stop that the driver has already started or reached:
 * add-on offers can replace the remaining route while the current stop stays
 * in progress.
 */
function selectCurrentStop(stops?: ManifestStop[] | null): ManifestStop | null {
  if (!stops?.length) return null;

  const sorted = [...stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  return (
    sorted.find((stop) => stop.status === 'IN_PROGRESS') ||
    sorted.find((stop) => stop.status === 'ARRIVED') ||
    sorted.find((stop) => stop.status === 'PENDING') ||
    null
  );
}

const OPEN_STOP_STATUSES = ['PENDING', 'IN_PROGRESS', 'ARRIVED'];
const CHANGED_BADGE_TTL_MS = 60_000;

/** Điểm đang đi tới đã bị đổi sang điểm khác mà không phải do tài xế vừa hoàn thành nó. */
export interface RouteChangeNotice {
  at: number;
  fromStopId: string | null;
  toStopId: string;
  toSequence: number;
  toType: ManifestStop['stopType'];
  toAddress: string | null;
}

export type StopChangeBadge = 'NEW' | 'MOVED';

/**
 * Chỉ báo khi stop đang đi tới CÒN mở mà điểm tới lại đổi (ghép đơn / điều phối
 * lại). Nếu stop cũ đã xong thì đó là tài xế tự đi tiếp, không phải đổi tuyến.
 */
function detectTargetChange(
  previousTarget: ManifestStop | null,
  nextStops: ManifestStop[] | undefined | null,
  nextTarget: ManifestStop | null,
): RouteChangeNotice | null {
  if (!previousTarget || !nextTarget || previousTarget.id === nextTarget.id) return null;
  const stillOpen = nextStops?.find((stop) => stop.id === previousTarget.id);
  if (!stillOpen || !OPEN_STOP_STATUSES.includes(stillOpen.status)) return null;
  return {
    at: Date.now(),
    fromStopId: previousTarget.id,
    toStopId: nextTarget.id,
    toSequence: nextTarget.sequenceOrder,
    toType: nextTarget.stopType,
    toAddress: nextTarget.address,
  };
}

interface RouteInfoCache {
  stopId: string;
  distanceKm: number;
  durationMin: number;
  coords: { latitude: number; longitude: number }[];
}

interface TaskState {
  manifests: Manifest[];
  offeredManifests: Manifest[];
  addonOffer: ManifestAddonOffer | null;
  /** Chuyến đang được chào (OFFERED) cho tài xế này — hộp thoại "ĐƠN HÀNG MỚI". */
  offeredManifest: Manifest | null;
  setOfferedManifest: (manifest: Manifest | null) => void;
  /**
   * Nạp lại offer đang chờ từ server (chuyến mới + đơn ghép). Socket chỉ tới
   * được lúc app mở và không phát lại, nên gọi khi nối lại socket, khi app
   * quay về foreground, khi bấm vào push và trong lúc poll.
   */
  recoverPendingOffers: (driverId: string) => Promise<void>;
  activeManifest: Manifest | null;
  currentStop: ManifestStop | null;
  isLoading: boolean;
  error: string | null;
  /** Đặt khi điểm đang đi tới bị đổi; giao diện hiện banner và rung nhẹ. */
  routeChangeNotice: RouteChangeNotice | null;
  dismissRouteChangeNotice: () => void;
  /** Stop mới/bị dời sau khi nhận đơn ghép, tự hết hạn sau 60 giây. */
  recentlyChangedStops: Record<string, StopChangeBadge>;

  fetchDriverManifests: (driverId?: string, silent?: boolean) => Promise<void>;
  setActiveManifest: (manifest: Manifest | null) => void;
  updateStopStatus: (
    stopId: string,
    status: 'IN_PROGRESS' | 'ARRIVED' | 'COMPLETED' | 'FAILED',
    details?: { notes?: string; evidenceImageUrl?: string }
  ) => Promise<void>;
  acceptManifest: (id: string) => Promise<void>;
  rejectManifest: (id: string, reason?: RejectionReasonInput) => Promise<void>;
  loadPendingAddonOffer: (driverId: string) => Promise<void>;
  setAddonOffer: (offer: ManifestAddonOffer | null) => void;
  acceptAddonOffer: (id: string, driverId: string) => Promise<void>;
  rejectAddonOffer: (id: string, driverId: string) => Promise<void>;
  location: { latitude: number; longitude: number; heading?: number } | null;
  setLocation: (loc: { latitude: number; longitude: number; heading?: number } | null) => void;

  /**
   * RouteScreen là 1 native-stack screen: rời trang (back) sẽ unmount hẳn nên
   * mọi useState cục bộ trong đó mất sạch. Km/phút còn lại tính từ OSRM cần
   * sống ở đây để rời rồi quay lại vẫn hiển thị ngay số gần nhất thay vì "--"
   * trong lúc chờ gọi lại API.
   */
  routeInfo: RouteInfoCache | null;
  setRouteInfo: (info: RouteInfoCache | null) => void;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  manifests: [],
  offeredManifests: [],
  addonOffer: null,
  offeredManifest: null,
  setOfferedManifest: (manifest) => set({ offeredManifest: manifest }),
  recoverPendingOffers: async (driverId: string) => {
    try {
      const [manifests, addonOffers] = await Promise.all([
        manifestApi.getManifests(),
        manifestApi.getPendingAddonOffers(driverId),
      ]);
      const now = Date.now();
      const stillOpen = manifests
        .filter(
          (manifest) =>
            manifest.status === 'OFFERED' &&
            manifest.driverId === driverId &&
            !!manifest.offerExpiresAt &&
            new Date(manifest.offerExpiresAt).getTime() > now,
        )
        .sort((a, b) => new Date(a.offerExpiresAt!).getTime() - new Date(b.offerExpiresAt!).getTime());
      set((state) => ({
        // Không giật offer mà tài xế đang xem sang offer khác.
        offeredManifest: state.offeredManifest ?? stillOpen[0] ?? null,
        addonOffer: state.addonOffer ?? addonOffers[0] ?? null,
      }));
    } catch (e: any) {
      console.warn('Cannot recover pending offers:', e?.message);
    }
  },
  activeManifest: null,
  currentStop: null,
  isLoading: false,
  error: null,
  routeChangeNotice: null,
  dismissRouteChangeNotice: () => set({ routeChangeNotice: null }),
  recentlyChangedStops: {},
  location: null,
  setLocation: (loc) => set({ location: loc }),
  routeInfo: null,
  setRouteInfo: (info) => set({ routeInfo: info }),

  fetchDriverManifests: async (driverId?: string, silent: boolean = false) => {
    if (!silent) set({ isLoading: true, error: null });
    try {
      const allManifests = await manifestApi.getManifests();
      const list = driverId ? allManifests.filter((m) => m.driverId === driverId || !m.driverId) : allManifests;

      const offeredList = list.filter((m) => m.status === 'OFFERED');
      
      // Find active/assigned manifest
      const active =
        list.find((m) => m.status === 'IN_PROGRESS') ||
        list.find((m) => m.status === 'ASSIGNED') ||
        null;
      const currentStop = selectCurrentStop(active?.stops);
      // Server đổi tuyến ngay dưới chân tài xế (vd nhận đơn ghép từ phiên khác).
      const notice = detectTargetChange(
        get().currentStop,
        active?.stops,
        currentStop,
      );

      set({
        manifests: list,
        offeredManifests: offeredList,
        activeManifest: active,
        currentStop,
        ...(notice ? { routeChangeNotice: notice } : {}),
      });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi tải danh sách chuyến hàng' });
    } finally {
      if (!silent) set({ isLoading: false });
    }
  },

  setActiveManifest: (manifest) => {
    set({ activeManifest: manifest, currentStop: selectCurrentStop(manifest?.stops) });
  },

  updateStopStatus: async (stopId, status, details) => {
    if (status === 'ARRIVED') {
      const network = await Network.getNetworkStateAsync();
      if (network.isConnected === false || network.isInternetReachable === false) {
        throw new Error('Cần kết nối mạng và GPS hiện tại để xác nhận đã đến nơi. ARRIVED không được lưu chờ.');
      }
    } else {
      if (status === 'COMPLETED') {
        throw new Error('POD must be submitted with a durable evidence photo.');
      }
      const stop = get().activeManifest?.stops?.find((item) => item.id === stopId);
      if (!stop) throw new Error('The stop is no longer on the active manifest.');
      // Late import avoids an initialization cycle: outbox refreshes this store
      // only after server confirmation.
      const { useOutboxStore } = require('../outbox/outboxStore');
      await useOutboxStore.getState().enqueueStatus(stop, status, details?.notes);
      return;
    }
    await manifestApi.updateStopStatus(stopId, status, details);
    watchWalletAfterOrderChange();

    const active = get().activeManifest;
    if (active && active.stops) {
      const updatedStops = active.stops.map((s) => (s.id === stopId ? { ...s, status } : s));
      const nextStop = selectCurrentStop(updatedStops);

      // Check if all stops completed
      const allDone = updatedStops.every((s) => ['COMPLETED', 'FAILED', 'CANCELED'].includes(s.status));
      const updatedManifest: Manifest = {
        ...active,
        status: allDone ? 'COMPLETED' : 'IN_PROGRESS',
        stops: updatedStops,
      };

      set({
        activeManifest: updatedManifest,
        currentStop: nextStop,
      });
    }
  },

  acceptManifest: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      await manifestApi.acceptManifest(id);
      watchWalletAfterOrderChange();

      // Get the driverId from the first manifest to refetch
      const driverId = get().manifests[0]?.driverId;
      await get().fetchDriverManifests(driverId || undefined);
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi nhận chuyến' });
    } finally {
      set({ isLoading: false });
    }
  },

  rejectManifest: async (id: string, reason?: RejectionReasonInput) => {
    set({ isLoading: true, error: null });
    try {
      await manifestApi.rejectManifest(id, reason);
      
      // Get the driverId from the first manifest to refetch
      const driverId = get().manifests[0]?.driverId;
      await get().fetchDriverManifests(driverId || undefined);
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi từ chối chuyến' });
    } finally {
      set({ isLoading: false });
    }
  },

  loadPendingAddonOffer: async (driverId: string) => {
    try {
      const offers = await manifestApi.getPendingAddonOffers(driverId);
      set({ addonOffer: offers[0] || null });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi tải đề xuất ghép đơn' });
    }
  },

  setAddonOffer: (offer) => set({ addonOffer: offer }),

  acceptAddonOffer: async (id: string, driverId: string) => {
    set({ isLoading: true, error: null });
    try {
      const previousStops = get().activeManifest?.stops;
      const previousTarget = get().currentStop;
      const manifest = await manifestApi.acceptAddonOffer(id, driverId);
      watchWalletAfterOrderChange();
      set({ addonOffer: null });
      get().setActiveManifest(manifest);

      // Nói rõ cho tài xế những gì vừa đổi: stop mới, stop bị dời, và điểm tới.
      const change = computeRouteChange(previousStops, manifest.stops);
      const badges: Record<string, StopChangeBadge> = {};
      change.newStopIds.forEach((stopId) => (badges[stopId] = 'NEW'));
      change.movedStopIds.forEach((stopId) => (badges[stopId] = 'MOVED'));
      const notice = detectTargetChange(previousTarget, manifest.stops, get().currentStop);
      set({
        recentlyChangedStops: badges,
        ...(notice ? { routeChangeNotice: notice } : {}),
      });
      if (Object.keys(badges).length > 0) {
        setTimeout(() => {
          set((state) => {
            const remaining = { ...state.recentlyChangedStops };
            Object.keys(badges).forEach((stopId) => delete remaining[stopId]);
            return { recentlyChangedStops: remaining };
          });
        }, CHANGED_BADGE_TTL_MS);
      }
      await get().fetchDriverManifests(driverId, true);
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi nhận đơn ghép' });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },

  rejectAddonOffer: async (id: string, driverId: string) => {
    set({ isLoading: true, error: null });
    try {
      await manifestApi.rejectAddonOffer(id, driverId);
      set({ addonOffer: null });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi từ chối đơn ghép' });
      throw e;
    } finally {
      set({ isLoading: false });
    }
  },
}));
