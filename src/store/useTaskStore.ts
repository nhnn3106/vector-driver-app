import { create } from 'zustand';
import { Manifest, ManifestStop } from '../types';
import { manifestApi } from '../api/manifestApi';

interface TaskState {
  manifests: Manifest[];
  activeManifest: Manifest | null;
  currentStop: ManifestStop | null;
  isLoading: boolean;
  error: string | null;

  fetchDriverManifests: (driverId?: string) => Promise<void>;
  setActiveManifest: (manifest: Manifest | null) => void;
  updateStopStatus: (
    stopId: string,
    status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED',
    notes?: string
  ) => Promise<void>;
  acceptManifest: (id: string) => Promise<void>;
  rejectManifest: (id: string) => Promise<void>;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  manifests: [],
  activeManifest: null,
  currentStop: null,
  isLoading: false,
  error: null,

  fetchDriverManifests: async (driverId?: string) => {
    set({ isLoading: true, error: null });
    try {
      const allManifests = await manifestApi.getManifests();
      const list = driverId ? allManifests.filter((m) => m.driverId === driverId || !m.driverId) : allManifests;

      // Find first active/assigned/offered manifest
      const active = list.find((m) => m.status === 'ASSIGNED' || m.status === 'IN_PROGRESS' || m.status === 'OFFERED') || list[0] || null;

      let currentStop: ManifestStop | null = null;
      if (active && active.stops) {
        const sorted = [...active.stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
        currentStop = sorted.find((s) => s.status === 'PENDING' || s.status === 'IN_PROGRESS') || sorted[sorted.length - 1] || null;
      }

      set({
        manifests: list,
        activeManifest: active,
        currentStop,
      });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi tải danh sách chuyến hàng' });
    } finally {
      set({ isLoading: false });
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
      const { manifests, activeManifest } = get();
      const updatedManifests = manifests.map(m => m.id === id ? { ...m, status: 'ASSIGNED' } : m);
      
      set({ 
        manifests: updatedManifests,
        activeManifest: activeManifest?.id === id ? { ...activeManifest, status: 'ASSIGNED' } : activeManifest,
      });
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
      const { manifests, activeManifest } = get();
      const updatedManifests = manifests.filter(m => m.id !== id); // Remove from list on reject
      
      let newActive = activeManifest;
      if (activeManifest?.id === id) {
        newActive = updatedManifests.find((m) => m.status === 'ASSIGNED' || m.status === 'IN_PROGRESS' || m.status === 'OFFERED') || updatedManifests[0] || null;
      }
      
      let currentStop = null;
      if (newActive && newActive.stops) {
        const sorted = [...newActive.stops].sort((a, b) => a.sequenceOrder - b.sequenceOrder);
        currentStop = sorted.find((s) => s.status === 'PENDING' || s.status === 'IN_PROGRESS') || sorted[sorted.length - 1] || null;
      }

      set({ 
        manifests: updatedManifests,
        activeManifest: newActive,
        currentStop: currentStop,
      });
    } catch (e: any) {
      set({ error: e.message || 'Lỗi khi từ chối chuyến' });
    } finally {
      set({ isLoading: false });
    }
  },
}));
