import type { ManifestStop } from '../types';

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface DriverLocation extends RouteCoordinate {
  heading?: number;
}

/** Điểm dừng còn lại sau điểm hiện tại, vẽ trên bản đồ theo đúng thứ tự tuyến. */
export interface UpcomingStopMarker {
  lat: number;
  lng: number;
  sequence: number;
  type: ManifestStop['stopType'];
  /** Stop vừa được ghép thêm hoặc bị dời thứ tự. */
  change?: 'NEW' | 'MOVED';
}

export interface RouteMapProps {
  location: DriverLocation | null;
  currentStop: ManifestStop;
  routeCoords: RouteCoordinate[];
  isPickup: boolean;
  upcomingStops?: UpcomingStopMarker[];
  /** Chiều cao (dp) phần đáy bản đồ bị thẻ thông tin che — camera fit tuyến phía trên phần này. */
  bottomInset?: number;
}
