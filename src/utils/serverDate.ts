/**
 * Thời gian từ các service Java (payment, order, fleet…) là LocalDateTime của
 * container chạy UTC, gửi về không kèm múi giờ ("2026-10-05T09:11:37.136").
 * `new Date()` hiểu chuỗi đó là giờ máy nên hiện lệch 7 tiếng — coi như UTC.
 * Chuỗi đã có "Z" hoặc offset (vd dispatcher/TypeORM) thì giữ nguyên.
 */
const HAS_ZONE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;
const HAS_TIME = /\d{2}:\d{2}/;

export const parseServerDate = (value: string | number | Date): Date => {
  if (typeof value !== 'string') return new Date(value);
  const iso = value.trim().replace(' ', 'T');
  return new Date(HAS_TIME.test(iso) && !HAS_ZONE.test(iso) ? `${iso}Z` : iso);
};
