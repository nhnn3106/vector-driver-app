import { API_CONFIG } from '../constants/config';
import { apiClient } from './client';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteResponse {
  distance: number; // km
  duration: number; // minutes
  coordinates: { latitude: number; longitude: number }[];
}

export const routingApi = {
  getRoute: async (origin: LatLng, destination: LatLng): Promise<RouteResponse> => {
    try {
      const response = await apiClient.post(`${API_CONFIG.AI_ROUTING_URL}/api/v1/routes/calculate`, {
        locations: [
          { latitude: origin.lat, longitude: origin.lng },
          { latitude: destination.lat, longitude: destination.lng }
        ]
      });

      const data = response.data?.data;
      
      if (!data || !data.geometry || !data.geometry.coordinates) {
        throw new Error('Invalid route geometry format');
      }

      // geometry.coordinates is array of [lon, lat]
      const coordinates = data.geometry.coordinates.map((coord: [number, number]) => ({
        latitude: coord[1],
        longitude: coord[0]
      }));

      return {
        distance: data.distance_km || 0,
        duration: data.duration_minutes || 0,
        coordinates
      };
    } catch (e: any) {
      console.error('[routingApi] getRoute Error:', e);
      throw e;
    }
  }
};
