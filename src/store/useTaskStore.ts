import { create } from 'zustand';
import { Manifest, ManifestAddonOffer, ManifestStop } from '../types';
import { manifestApi } from '../api/manifestApi';
import { useAuthStore } from './useAuthStore';
import { useWalletStore } from './useWalletStore';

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
  activeManifest: Manifest | null;
  currentStop: ManifestStop | null;
  isLoading: boolean;
  error: string | null;

  fetchDriverManifests: (driverId?: string, silent?: boolean) => Promise<void>;
  setActiveManifest: (manifest: Manifest | null) => void;
  updateStopStatus: (
    stopId: string,
    status: 'IN_PROGRESS' | 'ARRIVED' | 'COMPLETED' | 'FAILED',
    details?: { notes?: string; evidenceImageUrl?: string }
  ) => Promise<void>;
  acceptManifest: (id: string) => Promise<void>;
  rejectManifest: (id: string) => Promise<void>;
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
  activeManifest: null,
  currentStop: null,
  isLoading: false,
  error: null,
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

      set({
        manifests: list,
        offeredManifests: offeredList,
        activeManifest: active,
        currentStop,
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

  rejectManifest: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      await manifestApi.rejectManifest(id);
      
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
      const manifest = await manifestApi.acceptAddonOffer(id, driverId);
      watchWalletAfterOrderChange();
      set({ addonOffer: null });
      get().setActiveManifest(manifest);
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
