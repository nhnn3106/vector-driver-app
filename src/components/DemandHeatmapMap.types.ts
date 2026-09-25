import type { DemandCell } from '../types';

export interface DemandMapLocation {
  latitude: number;
  longitude: number;
}

export interface DemandHeatmapMapProps {
  location: DemandMapLocation | null;
  cells: DemandCell[];
  /** Cạnh ô lưới (độ) để vẽ ô vuông quanh tâm mỗi cell. */
  cellSizeDeg: number;
  /** Tăng giá trị này để đưa camera về vị trí tài xế. */
  recenterKey: number;
  onSelectCell: (cell: DemandCell | null) => void;
}
