import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { useAuthStore } from '../store/useAuthStore';
import { useOutboxStore } from './outboxStore';

/** Mounted once above navigation; works in production and uses real network state. */
export function OutboxCoordinator() {
  const userId = useAuthStore((state) => state.driver?.userId);
  const driverId = useAuthStore((state) => state.driver?.id);
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    void useOutboxStore.getState().hydrate().then(() => useOutboxStore.getState().sync());
    const network = Network.addNetworkStateListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      useOutboxStore.getState().setOnline(online);
      if (online) void useOutboxStore.getState().sync();
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void useOutboxStore.getState().sync();
    });
    // Backoff deadlines also progress while the app stays open with no network event.
    const timer = setInterval(() => void useOutboxStore.getState().sync(), 15_000);
    return () => { network.remove(); app.remove(); clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (token && userId && driverId) void useOutboxStore.getState().sync();
  }, [token, userId, driverId]);

  return null;
}
