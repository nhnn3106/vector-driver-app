import { DemoOrder } from '../types';

export const demoOrders: DemoOrder[] = [
  {
    id: 'VX-24817',
    bucket: 'home',
    service: 'Giao hàng',
    vehicle: 'Xe máy',
    distanceToPickupKm: 1.8,
    tripDistanceKm: 7.6,
    payoutVnd: 128000,
    pickupAddress: '18 Lê Thánh Tôn, Bến Nghé, Quận 1',
    dropoffAddress: '58 Nguyễn Gia Trí, Phường 25, Bình Thạnh',
    recipientName: 'Khánh Linh',
    note: 'Hàng dễ vỡ, vui lòng giữ thẳng đứng.',
    updatedLabel: 'Vừa cập nhật',
    status: 'available',
  },
  {
    id: 'VX-24831',
    bucket: 'home',
    service: 'Giao hàng',
    vehicle: 'Xe bán tải',
    distanceToPickupKm: 2.4,
    tripDistanceKm: 18.3,
    payoutVnd: 356000,
    pickupAddress: '122 Hoàng Văn Thụ, Phường 8, Phú Nhuận',
    dropoffAddress: 'Khu đô thị Vạn Phúc, Hiệp Bình Phước, Thủ Đức',
    recipientName: 'Quốc Bảo',
    updatedLabel: 'Cập nhật 3 phút trước',
    status: 'available',
  },
  {
    id: 'VX-24844',
    bucket: 'long-haul',
    service: 'Giao hàng',
    vehicle: 'Xe tải nhẹ',
    distanceToPickupKm: 4.6,
    tripDistanceKm: 62.8,
    payoutVnd: 914000,
    pickupAddress: 'Khu công nghiệp Tân Bình, Phường Tây Thạnh, Tân Phú',
    dropoffAddress: 'Phường Long Bình Tân, Biên Hòa, Đồng Nai',
    recipientName: 'Minh Khoa',
    note: 'Có hỗ trợ bốc xếp tại điểm giao.',
    updatedLabel: 'Cập nhật 6 phút trước',
    status: 'available',
  },
  {
    id: 'VX-24858',
    bucket: 'other',
    service: 'Chở khách',
    vehicle: 'Xe máy',
    distanceToPickupKm: 3.2,
    tripDistanceKm: 12.1,
    payoutVnd: 166000,
    pickupAddress: 'Ga Sài Gòn, Phường 9, Quận 3',
    dropoffAddress: 'Sân bay Tân Sơn Nhất, Phường 2, Tân Bình',
    recipientName: 'Thiên An',
    updatedLabel: 'Cập nhật 8 phút trước',
    status: 'available',
  },
];

export function findDemoOrderById(id: string | string[] | undefined) {
  const orderId = Array.isArray(id) ? id[0] : id;
  return demoOrders.find((order) => order.id === orderId);
}
