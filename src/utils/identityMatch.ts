import { parseDocumentExpiry } from './documentExpiry';

/**
 * CCCD và GPLX nộp cùng hồ sơ phải của cùng một người (họ tên + ngày sinh). Khớp với
 * iam-service (IdentityMatch): họ tên không phân biệt hoa/thường và khoảng trắng thừa nhưng
 * phân biệt dấu ("Hà" ≠ "Hạ"); ngày sinh so theo ngày thật.
 */
export interface ScannedIdentity {
  fullName?: string | null;
  dateOfBirth?: string | null;
}

export const normalizeName = (name: string | null | undefined): string =>
  (name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleUpperCase('vi');

export const sameName = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const x = normalizeName(a);
  return x !== '' && x === normalizeName(b);
};

export const sameBirthDate = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const x = parseDocumentExpiry(a);
  const y = parseDocumentExpiry(b);
  return x.kind === 'date' && y.kind === 'date' && x.text === y.text;
};

/** Đủ bốn giá trị để đối chiếu chưa (thiếu thì không chặn, tài xế còn đường tự nhập tay). */
export const hasFullIdentity = (id: ScannedIdentity | null, license: ScannedIdentity | null): boolean =>
  !!id?.fullName?.trim() && !!id?.dateOfBirth?.trim() && !!license?.fullName?.trim() && !!license?.dateOfBirth?.trim();

/** Thông báo lỗi nếu CCCD và GPLX không cùng một người; null nếu khớp hoặc chưa đủ dữ liệu. */
export const identityMismatch = (id: ScannedIdentity | null, license: ScannedIdentity | null): string | null => {
  if (!hasFullIdentity(id, license)) return null;
  if (!sameName(id!.fullName, license!.fullName)) {
    return `Họ tên trên CCCD (${id!.fullName!.trim()}) không khớp họ tên trên GPLX (${license!.fullName!.trim()}). CCCD và GPLX phải là của cùng một người.`;
  }
  if (!sameBirthDate(id!.dateOfBirth, license!.dateOfBirth)) {
    return `Ngày sinh trên CCCD (${id!.dateOfBirth!.trim()}) không khớp ngày sinh trên GPLX (${license!.dateOfBirth!.trim()}). CCCD và GPLX phải là của cùng một người.`;
  }
  return null;
};

/**
 * Chủ xe trên đăng kiểm khác tài xế: không chặn (xe thuê, mượn, của công ty đều hợp lệ),
 * chỉ nhắc tài xế chuẩn bị giấy tờ chứng minh quyền sử dụng xe.
 */
export const ownerMismatchWarning = (ownerName: string | null | undefined, driverName: string | null | undefined): string | null => {
  if (!ownerName?.trim() || !driverName?.trim() || sameName(ownerName, driverName)) return null;
  return `Chủ xe trên giấy đăng kiểm (${ownerName.trim()}) khác họ tên của bạn (${driverName.trim()}). Nếu xe thuê, mượn hoặc của công ty, hãy chuẩn bị giấy tờ chứng minh quyền sử dụng xe khi được yêu cầu.`;
};
