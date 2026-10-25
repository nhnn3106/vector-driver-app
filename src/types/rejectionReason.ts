// Mã lý do khớp POST /api/v1/manifests/:id/reject (dispatcher-service
// reject-manifest.dto). Đây là lời tài xế báo, không phải chẩn đoán đã xác minh.
export const REJECTION_REASON_CODES = [
  'UNSPECIFIED',
  'PICKUP_ACCESS_DIFFICULT',
  'PICKUP_TOO_FAR',
  'DELIVERY_TOO_FAR',
  'INSUFFICIENT_ESCROW',
  'SCHEDULE_CONFLICT',
  'VEHICLE_CARGO_MISMATCH',
  'OTHER',
] as const;
export type RejectionReasonCode = (typeof REJECTION_REASON_CODES)[number];

export const REJECTION_REASON_LABELS: Record<RejectionReasonCode, string> = {
  UNSPECIFIED: 'Không nêu lý do',
  PICKUP_ACCESS_DIFFICULT: 'Điểm lấy hàng khó tiếp cận',
  PICKUP_TOO_FAR: 'Điểm lấy hàng quá xa',
  DELIVERY_TOO_FAR: 'Điểm giao hàng quá xa',
  INSUFFICIENT_ESCROW: 'Không đủ tiền ký quỹ',
  SCHEDULE_CONFLICT: 'Trùng lịch',
  VEHICLE_CARGO_MISMATCH: 'Xe không phù hợp với hàng',
  OTHER: 'Khác',
};

export const REJECTION_NOTE_MAX_LENGTH = 500;

export type RejectionReasonInput = {
  reasonCode: RejectionReasonCode;
  reasonNote?: string;
};

/** Cùng luật với backend: ghi chú được trim, 1–500 ký tự; "Khác" bắt buộc có ghi chú. */
export function validateRejectionReason(
  reasonCode: RejectionReasonCode,
  rawNote: string,
): { ok: true; value: RejectionReasonInput } | { ok: false; message: string } {
  if (!REJECTION_REASON_CODES.includes(reasonCode)) {
    return { ok: false, message: 'Lý do không hợp lệ.' };
  }
  const note = rawNote.trim();
  if (note.length > REJECTION_NOTE_MAX_LENGTH) {
    return { ok: false, message: `Ghi chú tối đa ${REJECTION_NOTE_MAX_LENGTH} ký tự.` };
  }
  if (reasonCode === 'OTHER' && !note) {
    return { ok: false, message: 'Vui lòng ghi rõ lý do khi chọn "Khác".' };
  }
  return { ok: true, value: note ? { reasonCode, reasonNote: note } : { reasonCode } };
}
