export type DriverStatus = 'AVAILABLE' | 'BUSY' | 'OFFLINE' | 'INCIDENT';
/** Trạng thái duyệt KYC của tài xế bên iam-service — khác với DriverStatus (online/offline) bên fleet-service. */
export type DriverVerifyStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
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
export type ManifestStopStatus = 'PENDING' | 'IN_PROGRESS' | 'ARRIVED' | 'SUCCESS' | 'COMPLETED' | 'FAILED' | 'CANCELED';
export type ManifestStatus = 'DRAFT' | 'OFFERED' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELED' | 'REJECTED';
/** Tai nạn hoặc hỏng xe — cùng luồng: tạm ngưng nhận chuyến, đơn đang chở chuyển cho tài xế khác. */
export type IncidentType = 'ACCIDENT' | 'BREAKDOWN';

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
  /** Mã kiện (vd ORD-12-P001), cùng thứ tự shipmentUnitIds — đóng lên ảnh bằng chứng. */
  packageCodes?: string[] | null;
  sequenceOrder: number;
  stopType: ManifestStopType;
  address: string | null;
  lat: number | null;
  lng: number | null;
  status: ManifestStopStatus;
  evidenceImageUrl?: string | null;
  /** Lý do giao không thành công khi status = FAILED. */
  failureReason?: string | null;
  /** Mốc server ghi nhận tài xế xác nhận đã đến (ARRIVED). */
  actualArrivalAt?: string | null;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  packageWeight?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Phí ship của đơn — với đơn COD, tài xế thu tiền mặt trực tiếp từ khách cùng lúc với declaredValue (đơn PREPAID thì shop đã trả trước). */
  shippingFee?: number;
  /** "COD" = người nhận trả phí ship, "PREPAID" = ví doanh nghiệp trả phí ship. */
  paymentMethod?: string;
  /** Tổng giá trị khai báo của kiện hàng — cơ sở escrow ví tài xế lúc nhận chuyến. */
  declaredValue?: number;
  /**
   * Tiền hàng cần thu ở điểm giao = giá khai các kiện chưa "Đã thanh toán"
   * (cả đơn COD lẫn PREPAID). null = điểm dừng tạo trước khi có cột này.
   */
  codAmount?: number | string | null;
  /** Tiền hàng từng kiện, cùng thứ tự shipmentUnitIds (null = điểm dừng cũ). */
  packageCodValues?: (number | string)[] | null;
  /** Kiện tài xế không tick khi hoàn tất điểm dừng. */
  missingUnitIds?: string[] | null;
  missingReason?: string | null;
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


/** Một ô lưới (~1km) trên bản đồ: số đơn (cung) và số tài xế online; không có thông tin đơn. */
export interface DemandCell {
  lat: number;
  lng: number;
  orders: number;
  drivers: number;
}

/** Một khoảng số đơn trên chú thích; max = null là khoảng cuối, không giới hạn trên. */
export interface DemandBand {
  min: number;
  max: number | null;
}

/** Vị trí một tài xế online khác quanh bạn (không kèm danh tính). */
export interface DemandDriver {
  lat: number;
  lng: number;
}

export interface DemandHeatmap {
  generatedAt: string;
  /** Cạnh ô lưới (độ); lat/lng của mỗi ô là tâm ô. */
  cellSizeDeg?: number;
  /** Số giờ gần nhất dùng để đếm đơn. */
  windowHours?: number;
  bands?: DemandBand[];
  cells: DemandCell[];
  drivers?: DemandDriver[];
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
