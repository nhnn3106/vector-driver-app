/**
 * Hạn GPLX / giấy đăng kiểm như in trên giấy: dd/MM/yyyy, hoặc "Không thời hạn"
 * (một số hạng GPLX). iam-service kiểm lại khi nộp hồ sơ; ở đây chỉ để báo sớm
 * trước khi tài xế bấm gửi.
 */
export type DocumentExpiry =
  | { kind: 'date'; date: Date; text: string }
  | { kind: 'none' }
  | { kind: 'invalid' };

const pad = (value: number) => String(value).padStart(2, '0');

export const parseDocumentExpiry = (raw: string | null | undefined): DocumentExpiry => {
  const text = (raw ?? '').trim();
  if (!text) return { kind: 'invalid' };
  if (/không\s*thời\s*hạn|khong\s*thoi\s*han/i.test(text.normalize('NFC'))) return { kind: 'none' };

  let day: number;
  let month: number;
  let year: number;
  const dayFirst = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const yearFirst = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (dayFirst) {
    [day, month, year] = [Number(dayFirst[1]), Number(dayFirst[2]), Number(dayFirst[3])];
  } else if (yearFirst) {
    [year, month, day] = [Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3])];
  } else {
    return { kind: 'invalid' };
  }
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { kind: 'invalid' };
  }
  return { kind: 'date', date, text: `${pad(day)}/${pad(month)}/${year}` };
};

/** Giấy tờ còn giá trị hết ngày ghi trên giấy. */
export const isDocumentExpired = (expiry: DocumentExpiry, now: Date = new Date()): boolean => {
  if (expiry.kind !== 'date') return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return expiry.date.getTime() < today.getTime();
};

/**
 * Lỗi cần báo cho một ô hạn sử dụng, hoặc null nếu hợp lệ. allowNoExpiry: GPLX
 * có thể "Không thời hạn", giấy đăng kiểm thì luôn có ngày.
 */
export const documentExpiryProblem = (
  raw: string,
  documentName: string,
  allowNoExpiry: boolean,
  now: Date = new Date(),
): string | null => {
  const expiry = parseDocumentExpiry(raw);
  if (expiry.kind === 'invalid' || (expiry.kind === 'none' && !allowNoExpiry)) {
    return `Vui lòng nhập hạn ${documentName} theo dạng dd/mm/yyyy.`;
  }
  if (expiry.kind === 'date' && isDocumentExpired(expiry, now)) {
    return `${documentName.charAt(0).toUpperCase()}${documentName.slice(1)} đã hết hạn (hạn đến ngày ${expiry.text}).`;
  }
  return null;
};
