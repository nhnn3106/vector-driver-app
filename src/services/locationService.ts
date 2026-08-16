import * as Location from 'expo-location';
import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../api/config';

let socket: Socket | null = null;
let locationSubscription: Location.LocationSubscription | null = null;

export const locationService = {
  // Initialize Socket.io connection to location-service
  connectSocket: (driverId: string, vehicleId?: string) => {
    if (socket && socket.connected) return;

    try {
      socket = io(API_CONFIG.SOCKET_LOCATION_URL, {
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
      });

      socket.on('connect', () => {
        console.log('[LocationService] Socket connected to location-service:', socket?.id);
        if (driverId) {
          socket?.emit('driver:join', { driverId, vehicleId });
        }
      });

      socket.on('disconnect', () => {
        console.log('[LocationService] Socket disconnected');
      });
    } catch (e: any) {
      console.warn('[LocationService] Failed to connect socket:', e.message);
    }
  },

  // Start periodic GPS tracking and emit to location-service
  startLocationTracking: async (driverId: string, vehicleId?: string) => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        console.warn('[LocationService] Location permission denied');
        return;
      }

      locationService.connectSocket(driverId, vehicleId);

      // Subscribe to location updates
      locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 4000, // Every 4 seconds
          distanceInterval: 10, // Or every 10 meters
        },
        (loc) => {
          const payload = {
            driverId,
            vehicleId: vehicleId || null,
            lat: loc.coords.latitude,
            lng: loc.coords.longitude,
            speed: loc.coords.speed || 0,
            heading: loc.coords.heading || 0,
            timestamp: new Date().toISOString(),
          };

          // Emit to websocket
          if (socket && socket.connected) {
            socket.emit('driver:location_update', payload);
          }

          // Also post to REST endpoint as fallback
          fetch(`${API_CONFIG.LOCATION_URL}/api/v1/location`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }).catch(() => {});
        }
      );
    } catch (e: any) {
      console.warn('[LocationService] Error tracking position:', e.message);
    }
  },

  // Stop GPS tracking
  stopLocationTracking: () => {
    if (locationSubscription) {
      locationSubscription.remove();
      locationSubscription = null;
    }
    if (socket) {
      socket.disconnect();
      socket = null;
    }
  },
};
