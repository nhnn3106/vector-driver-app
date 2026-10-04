export type DriverStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE' | 'INCIDENT';
/** Trạng thái duyệt KYC của tài xế bên iam-service — khác với DriverStatus (online/offline) bên fleet-service. */
export type DriverVerifyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type TaskType = 'PICKUP' | 'DELIVERY' | 'RETURN';
export type TaskStatus = 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'FAILED' | 'CANCELLED';

export type ArrivalExceptionStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ArrivalExceptionReason = 'PIN_LOCATION_INACCURATE' | 'ACCESS_RESTRICTED' | 'LARGE_BUILDING_OR_COMPLEX' | 'SAFE_STOPPING_POINT' | 'GPS_DRIFT' | 'ROAD_ACCESS_BLOCKED' | 'OTHER';

export interface ArrivalExceptionRequest {
  id: string;
  manifestId: string;
  stopId: string;
  driverId: string;
  reasonCode: ArrivalExceptionReason | string;
  reasonNote?: string | null;
  requestLatitude: number;
  requestLongitude: number;
  requestDistanceMeters: number;
  requestedAt: string;
  status: ArrivalExceptionStatus;
  decisionBy?: string | null;
  decisionAt?: string | null;
  decisionNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArrivalExceptionDecision {
  decision: 'APPROVED' | 'REJECTED';
  decisionNote?: string;
}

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
export type ManifestStopStatus = 'PENDING' | 'IN_PROGRESS' | 'ARRIVED' | 'SUCCESS' | 'COMPLETED' | 'FAILED' | 'CANCELED';
export type ManifestStatus = 'DRAFT' | 'OFFERED' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'REJECTED';
export type IncidentType = 'BREAKDOWN' | 'ACCIDENT' | 'WEATHER' | 'TRAFFIC_JAM';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Driver {
  id: string;
  userId: string;
  fullName?: string;
  phoneNumber?: string;
  licenseNumber: string;
  licenseClass?: string | null;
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
  /** Năng lực lạnh theo đăng kiểm; chỉ có hiệu lực khi refrigerationVerified. */
  refrigeration?: 'NONE' | 'CHILLED' | 'FROZEN';
  refrigerationVerified?: boolean;
  currentDriverId: string | null;
  status: string;
}

export interface ManifestStop {
  id: string;
  manifestId: string;
  orderId: string;
  orderCode: string | null;
  shipmentUnitIds?: string[] | null;
  /** Tên kiện hàng doanh nghiệp đặt, mỗi phần tử ứng với một kiện lấy/giao ở điểm này. */
  packageNames?: string[] | null;
  /** shipmentUnitId -> cờ hàng (lạnh / dễ vỡ / giữ thẳng đứng) và kích thước của kiện. */
  unitSpecs?: Record<string, { fragile?: boolean; keepUpright?: boolean; temperatureRequirement?: string }> | null;
  sequenceOrder: number;
  stopType: ManifestStopType;
  address: string | null;
  lat: number | null;
  lng: number | null;
  status: ManifestStopStatus;
  evidenceImageUrl?: string | null;
  /** Lý do giao không thành công khi status = FAILED. */
  failureReason?: string | null;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  packageWeight?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Phí ship của đơn — với đơn COD, tài xế thu tiền mặt trực tiếp từ khách cùng lúc với declaredValue (đơn PREPAID thì shop đã trả trước). */
  shippingFee?: number;
  /** "COD" hay "PREPAID" — đơn COD thì declaredValue cũng chính là tiền thu hộ từ người nhận. */
  paymentMethod?: string;
  /** Tổng giá trị khai báo của kiện hàng — cơ sở escrow ví tài xế lúc lấy hàng, và với đơn COD cũng là số tiền cần thu hộ. */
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
  /** Chỉ có khi status = OFFERED: hạn tài xế phải nhận/từ chối. */
  offerExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ManifestAddonOfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'SUPERSEDED';

export interface ManifestAddonOfferStop {
  /** Id của stop đã có trên chuyến; vắng với stop thuộc đơn ghép mới. */
  stopId?: string;
  status?: string;
  isNew?: boolean;
  /** Phút kể từ bây giờ tới điểm này theo tuyến đề xuất. */
  etaMin?: number;
  /** Chỉ stop GIAO của đơn cũ: trễ thêm bao nhiêu phút so với ETA hiện tại. */
  delayMin?: number;
  customerName?: string;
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
  /** Chỉ có ở offer do router chèn đơn tạo ra (đổi thứ tự các điểm dừng đang chờ). */
  reordered?: boolean;
  firstStopChanged?: boolean;
  previousTargetStopId?: string | null;
  newTargetStopId?: string | null;
  maxOldDeliveryDelayMin?: number;
}

export interface ManifestAddonOffer {
  id: string;
  manifestId: string;
  driverId: string;
  vehicleId: string;
  baseManifestVersion: number;
  newOrderIds: string[];
  /** Kiện của đơn ghép (OrderInputDto) — mang cờ lạnh / dễ vỡ / giữ thẳng đứng. */
  newOrderSnapshots?: { fragile?: boolean; keepUpright?: boolean; temperatureRequirement?: string }[];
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
  marginLoanBalance?: number;
  creditLimit?: number;
  currency: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletDepositQrDto {
  userId: number | string;
  suggestedAmount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  transferContent: string;
  qrImageUrl: string;
  /** Mã ngắn trong transferContent hết hạn sau mốc này (ISO-8601). */
  expiresAt: string;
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
  /** Phiên thu hộ ở Redis hết hạn sau mốc này (ISO-8601). */
  expiresAt: string;
}

export interface DeliveryCollectionStatusDto {
  orderId: string;
  /** PENDING: chưa thấy chuyển khoản khớp. SUCCESS: đã khớp và ghi có. NOT_FOUND: chưa từng tạo QR. */
  status: 'PENDING' | 'SUCCESS' | 'NOT_FOUND';
  amount?: number;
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
  /** BALANCE = rút tiền thường; COLLATERAL = hoàn ký quỹ. */
  source?: 'BALANCE' | 'COLLATERAL';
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


export type DemandLevel = 'LOW' | 'MEDIUM' | 'HIGH';

/** Một ô lưới (~1km) trên heatmap nhu cầu; chỉ là số liệu gộp, không có thông tin đơn. */
export interface DemandCell {
  lat: number;
  lng: number;
  orders: number;
  drivers: number;
  score: number;
  level: DemandLevel;
}

export interface DemandHeatmap {
  generatedAt: string;
  /** Cạnh ô lưới (độ); lat/lng của mỗi ô là tâm ô. */
  cellSizeDeg?: number;
  cells: DemandCell[];
}

/** Hạng thành viên — khớp enum MembershipTier của order-service. */
export type MembershipTier = 'DONG' | 'BAC' | 'VANG' | 'KIM_CUONG';

/** Hạng của tài xế, xét lại mỗi tuần theo sao trung bình + tỉ lệ giao thành công/đúng hạn. */
export interface DriverTierInfo {
  driverId: string;
  tier: MembershipTier;
  tierLabel: string;
  avgRating: number;
  ratingCount: number;
  successRate: number;
  onTimeRate: number;
  deliveryCount: number;
  windowDays: number;
  /** Phí nền tảng áp cho đơn giao tiếp theo, vd 0.08 = 8%. */
  platformFeeRate: number;
  evaluatedAt?: string | null;
  nextTier?: {
    tier: MembershipTier;
    tierLabel: string;
    minAvgRating: number;
    minSuccessRate: number;
    minOnTimeRate: number;
    minDeliveries: number;
    platformFeeRate: number;
  } | null;
}

/** Đánh giá doanh nghiệp để lại cho tài xế trên một đơn. */
export interface DriverRatingReceived {
  orderId: string;
  orderCode?: string | null;
  driverId: string;
  stars: number;
  comment?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
