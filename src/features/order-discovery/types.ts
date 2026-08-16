export type DiscoveryTab = 'home' | 'long-haul' | 'other';

export type DeliveryService = 'Giao hàng' | 'Chở khách';

export type VehicleType = 'Xe máy' | 'Xe bán tải' | 'Xe tải nhẹ';

export type DemoOrderStatus = 'available' | 'accepted' | 'in-transit' | 'delivered';

export interface DemoOrder {
  id: string;
  bucket: DiscoveryTab;
  service: DeliveryService;
  vehicle: VehicleType;
  distanceToPickupKm: number;
  tripDistanceKm: number;
  payoutVnd: number;
  pickupAddress: string;
  dropoffAddress: string;
  recipientName: string;
  note?: string;
  updatedLabel: string;
  status: DemoOrderStatus;
}

export interface OrderFilters {
  service?: DeliveryService;
  vehicle?: VehicleType;
}
