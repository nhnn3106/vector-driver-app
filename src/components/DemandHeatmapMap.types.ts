import type { DemandBand, DemandCell, DemandDriver } from '../types';

export interface DemandMapLocation {
  latitude: number;
  longitude: number;
}

export interface DemandHeatmapMapProps {
  location: DemandMapLocation | null;
  cells: DemandCell[];
  /** Các khoảng số đơn; màu của ô theo khoảng chứa số đơn của ô. */
  bands: DemandBand[];
  /** Tài xế online khác quanh bạn, vẽ bằng icon xe tải. */
  drivers: DemandDriver[];
  /** Cạnh ô lưới (độ) để vẽ ô vuông quanh tâm mỗi cell. */
  cellSizeDeg: number;
  /** Tăng giá trị này để đưa camera về vị trí tài xế. */
  recenterKey: number;
  onSelectCell: (cell: DemandCell | null) => void;
}
