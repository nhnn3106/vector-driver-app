export type DriverStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE';
export type TaskType = 'PICKUP' | 'DELIVERY' | 'RETURN';
export type TaskStatus = 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'FAILED' | 'CANCELLED';

export interface Task {
  id: string;
  manifestId?: string;
  orderId: string;
  taskType: TaskType;
  sequenceOrder: number;
  status: TaskStatus;
  address?: string;
  lat?: number;
  lng?: number;
}
export type ManifestStopType = 'PICKUP' | 'DELIVERY' | 'RETURN';
export type ManifestStopStatus = 'PENDING' | 'IN_PROGRESS' | 'ARRIVED' | 'COMPLETED' | 'FAILED' | 'CANCELED';
export type ManifestStatus = 'DRAFT' | 'OFFERED' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'REJECTED';
export type IncidentType = 'BREAKDOWN' | 'ACCIDENT' | 'WEATHER' | 'TRAFFIC_JAM';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Driver {
  id: string;
  userId: string;
  fullName?: string;
  phone?: string;
  licenseNumber: string;
  currentVehicleId: string | null;
  status: DriverStatus;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  vehicleType: string;
  maxWeight: number;
  boxLength: number;
  boxWidth: number;
  boxHeight: number;
  currentDriverId: string | null;
  status: string;
}

export interface ManifestStop {
  id: string;
  manifestId: string;
  orderId: string;
  orderCode: string | null;
  sequenceOrder: number;
  stopType: ManifestStopType;
  address: string | null;
  lat: number | null;
  lng: number | null;
  status: ManifestStopStatus;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  packageWeight?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Tiền hàng cần thu hộ từ người nhận (0/undefined = không cần thu hộ). */
  codAmount?: number;
  /** Phí ship của đơn — với đơn COD, tài xế thu tiền mặt trực tiếp từ khách cùng lúc với codAmount (đơn PREPAID thì shop đã trả trước). */
  shippingFee?: number;
  /** "COD" hay "PREPAID" — cách doanh nghiệp trả phí ship của đơn này. */
  paymentMethod?: string;
  /** Tổng giá trị khai báo của kiện hàng — cơ sở escrow ví tài xế lúc lấy hàng. */
  declaredValue?: number;
  /** Id người dùng IAM của doanh nghiệp đặt đơn. */
  businessUserId?: string;
}

export interface Manifest {
  id: string;
  manifestCode: string;
  driverId: string | null;
  vehicleId: string | null;
  zoneId: string | null;
  status: ManifestStatus;
  totalWeight: number;
  totalVolume: number;
  totalOrders: number;
  totalDistanceKm: number;
  estimatedDurationMinutes: number;
  weightUtilizationPercent: number;
  volumeUtilizationPercent: number;
  stops: ManifestStop[];
  createdAt: string;
  updatedAt: string;
}

export type ManifestAddonOfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'SUPERSEDED';

export interface ManifestAddonOfferStop {
  orderId: string;
  orderCode?: string;
  sequence: number;
  type: ManifestStopType;
  address?: string;
  lat: number;
  lng: number;
  weightKg?: number;
  volumeCbm?: number;
}

export interface ManifestAddonOfferMetrics {
  totalOrders: number;
  totalWeightKg: number;
  totalVolumeCbm: number;
  totalDistanceKm: number;
  estimatedMinutes: number;
  weightUtilizationPercent?: number;
  volumeUtilizationPercent?: number;
  additionalDistanceKm: number;
  additionalMinutes: number;
}

export interface ManifestAddonOffer {
  id: string;
  manifestId: string;
  driverId: string;
  vehicleId: string;
  baseManifestVersion: number;
  newOrderIds: string[];
  proposedStops: ManifestAddonOfferStop[];
  proposedMetrics: ManifestAddonOfferMetrics;
  status: ManifestAddonOfferStatus;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncidentReportRequest {
  driverId: string;
  taskId?: string;
  manifestId?: string;
  vehicleId?: string;
  incidentType: IncidentType;
  severity: IncidentSeverity;
  description: string;
  lat?: number;
  lng?: number;
  evidenceImages?: string;
}

export interface Wallet {
  id: number;
  userId: number | string;
  balance: number;
  holdBalance: number;
  codHoldingBalance: number;
  codLimit: number;
  isCodLocked: boolean;
  depositBalance?: number;
  marginLoanBalance?: number;
  creditLimit?: number;
  currency: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CodSettlementQrDto {
  driverId: number | string;
  amountToSettle: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
}

export interface WalletDepositQrDto {
  userId: number | string;
  suggestedAmount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
}

export interface DeliveryCollectionQrDto {
  orderId: string;
  orderCode: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
}

export interface DriverAdvanceT0 {
  id: number;
  advanceCode: string;
  driverId: number | string;
  manifestId: string;
  manifestCode?: string;
  tripEarnings: number;
  feeRate: number;
  feeAmount: number;
  netDisbursed: number;
  status: string;
  disbursedAt?: string;
}

export interface BankAccount {
  id: number;
  userId: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  isDefault: boolean;
  createdAt?: string;
}

export type WithdrawalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface WithdrawalRequest {
  id: number;
  requestCode: string;
  userId: string;
  /** Số tiền trừ khỏi ví, đã bao gồm phí. */
  amount: number;
  feeAmount: number;
  /** Số thực nhận về ngân hàng. */
  netAmount: number;
  status: WithdrawalStatus;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  rejectReason?: string | null;
  requestedAt: string;
  processedAt?: string | null;
}

export interface PaymentTransaction {
  id: number;
  amount: number;
  orderId?: string;
  transactionType:
    | 'DEPOSIT'
    | 'WITHDRAWAL'
    | 'COD_COLLECTED'
    | 'COD_SETTLEMENT'
    | 'ADVANCE_T0_DISBURSEMENT'
    | 'TRIP_PAYOUT'
    | 'MARGIN_LOAN'
    | 'PLATFORM_FEE'
    | string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED' | string;
  referenceCode?: string;
  description?: string;
  createdAt: string;
}

