import type { ManifestStop } from '../types';

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface DriverLocation extends RouteCoordinate {
  heading?: number;
}

export interface RouteMapProps {
  location: DriverLocation | null;
  currentStop: ManifestStop;
  routeCoords: RouteCoordinate[];
  isPickup: boolean;
}
