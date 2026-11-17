/**
 * Định dạng tiền dùng chung của app tài xế, cùng chuẩn với web admin/doanh nghiệp:
 * `25.000đ` — hậu tố đ, không dấu cách, làm tròn tới đồng.
 */
export function formatVnd(value: number | null | undefined): string {
  const amount = Number.isFinite(value) ? Math.round(value as number) : 0;
  return `${amount.toLocaleString('vi-VN')}đ`;
}

/** Chỉ phần số có dấu chấm ngăn nghìn (`25.000`), cho ô nhập số tiền. */
export function formatVndDigits(value: number | null | undefined): string {
  const amount = Number.isFinite(value) ? Math.round(value as number) : 0;
  return amount.toLocaleString('vi-VN');
}
