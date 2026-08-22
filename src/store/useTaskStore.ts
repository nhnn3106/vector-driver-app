import { create } from 'zustand';
import { Manifest, ManifestStop } from '../types';
import { manifestApi } from '../api/manifestApi';

interface TaskState {
  manifests: Manifest[];
  offeredManifests: Manifest[];
  activeManifest: Manifest | null;
  currentStop: ManifestStop | null;
  isLoading: boolean;
  error: string | null;

  fetchDriverManifests: (driverId?: string, silent?: boolean) => Promise<void>;
  setActiveManifest: (manifest: Manifest | null) => void;
  updateStopStatus: (
    stopId: string,
    status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED',
    notes?: string
  ) => Promise<void>;
  acceptManifest: (id: string) => Promise<void>;
  rejectManifest: (id: string) => Promise<void>;
  location: { latitude: number; longitude: number; heading?: number } | null;
  setLocation: (loc: { latitude: number; longitude: number; heading?: number } | null) => void;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  manifests: [],
  offeredManifests: [],
  activeManifest: null,
  currentStop: null,
  isLoading: false,
  error: null,
  location: null,
  setLocation: (loc) => set({ location: loc }),

  fetchDriverManifests: async (driverId?: string, silent: boolean = false) => {
    if (!silent) set({ isLoading: true, error: null });
    try {
      const allManifests = await manifestApi.getManifests();
      const list = driverId ? allManifests.filter((m) => m.driverId === driverId || !m.driverId) : allManifests;

      const offeredList = list.filter((m) => m.status === 'OFFERED');
      
      // Find active/assigned manifest
      const active = list.find((m) => m.status === 'ASSIGNED' || m.status === 'IN_PROGRESS') || null;

      let currentStop: ManifestStop | null = null;
      if (active && active.stops) {
        const sorted = [...active.stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
        currentStop = sorted.find((s) => s.status === 'PENDING' || s.status === 'IN_PROGRESS') || sorted[sorted.length - 1] || null;
      }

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
    let currentStop: ManifestStop | null = null;
    if (manifest && manifest.stops) {
      const sorted = [...manifest.stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
      currentStop = sorted.find((s) => s.status === 'PENDING' || s.status === 'IN_PROGRESS') || sorted[sorted.length - 1] || null;
    }
    set({ activeManifest: manifest, currentStop });
  },

  updateStopStatus: async (stopId, status, notes) => {
    await manifestApi.updateStopStatus(stopId, status, notes);

    const active = get().activeManifest;
    if (active && active.stops) {
      const updatedStops = active.stops.map((s) => (s.id === stopId ? { ...s, status } : s));
      const sorted = [...updatedStops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
      const nextStop = sorted.find((s) => s.status === 'PENDING' || s.status === 'IN_PROGRESS') || null;

      // Check if all stops completed
      const allDone = updatedStops.every((s) => s.status === 'COMPLETED' || s.status === 'FAILED');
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
      
      // Get the driverId from the first manifest to refetch
      const driverId = get().manifests[0]?.driverId;
      await get().fetchDriverManifests(driverId);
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
      await get().fetchDriverManifests(driverId);
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi từ chối chuyến' });
    } finally {
      set({ isLoading: false });
    }
  },
}));
