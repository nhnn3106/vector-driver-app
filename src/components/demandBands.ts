import type { DemandBand } from '../types';

// Khớp buildBands(2, [4, 7, 10]) của dispatcher-service, dùng khi backend cũ chưa trả bands.
export const DEFAULT_DEMAND_BANDS: DemandBand[] = [
  { min: 2, max: 3 },
  { min: 4, max: 6 },
  { min: 7, max: 9 },
  { min: 10, max: null },
];

// Vàng → đỏ đậm: càng nhiều đơn càng đậm. Tránh màu xanh lá vì icon tài xế dùng màu đó.
const PALETTE = ['#FACC15', '#F97316', '#DC2626', '#7F1D1D'];
const OUTLINE_PALETTE = ['#CA8A04', '#C2410C', '#991B1B', '#450A0A'];

/** Màu tài xế, giống marker tài xế đang rảnh trên web doanh nghiệp. */
export const DRIVER_ICON_COLOR = '#00C853';

const pick = (palette: string[], index: number, count: number) =>
  count <= 1
    ? palette[palette.length - 1]
    : palette[Math.round((index * (palette.length - 1)) / (count - 1))];

export const bandColor = (index: number, count: number) => pick(PALETTE, index, count);
export const bandOutlineColor = (index: number, count: number) => pick(OUTLINE_PALETTE, index, count);

/** Vị trí khoảng chứa `orders`; dưới khoảng đầu vẫn tính là khoảng đầu. */
export const bandIndexOf = (orders: number, bands: DemandBand[]) => {
  let index = 0;
  bands.forEach((band, i) => {
    if (orders >= band.min) index = i;
  });
  return index;
};

export const formatBand = (band: DemandBand) =>
  band.max === null ? `≥${band.min}` : band.max === band.min ? `${band.min}` : `${band.min}–${band.max}`;
