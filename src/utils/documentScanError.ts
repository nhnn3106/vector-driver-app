import axios from 'axios';

/** Mã iam-service gắn vào data của lỗi 422 khi ảnh không đúng loại giấy tờ của ô tải lên. */
export const WRONG_DOCUMENT_TYPE_CODE = 'WRONG_DOCUMENT_TYPE';

const unprocessableData = (error: unknown): { code?: string } | null => {
  if (!axios.isAxiosError(error) || error.response?.status !== 422) return null;
  const data = error.response?.data?.data;
  return data && typeof data === 'object' ? (data as { code?: string }) : null;
};

/** Ảnh tải vào ô này không phải loại giấy tờ của ô (vd. ảnh GPLX bỏ vào ô CCCD). */
export const isWrongDocumentTypeError = (error: unknown): boolean =>
  unprocessableData(error)?.code === WRONG_DOCUMENT_TYPE_CODE;

/**
 * iam-service trả 422 kèm các trường đã đọc khi GPLX / giấy đăng kiểm trong ảnh đã hết hạn —
 * khác 422 "không đọc rõ ảnh" (không có data) và khác 422 sai loại giấy tờ (có code riêng).
 */
export const isExpiredDocumentError = (error: unknown): boolean => {
  const data = unprocessableData(error);
  return !!data && data.code !== WRONG_DOCUMENT_TYPE_CODE;
};
