/**
 * Một dòng nhắc tài xế về hàng đặc thù, VD "ĐÔNG LẠNH ≤ −18°C · 1 kiện DỄ VỠ — không chồng".
 * Nguồn: manifest_stops.unitSpecs (chuyến/điểm dừng) hoặc newOrderSnapshots (đơn ghép).
 */
export interface CargoFlags {
  fragile?: boolean | null;
  keepUpright?: boolean | null;
  temperatureRequirement?: string | null;
}

export const summarizeCargoFlags = (units?: CargoFlags[] | null): string | null => {
  if (!Array.isArray(units) || units.length === 0) return null;
  const parts: string[] = [];
  if (units.some((unit) => unit?.temperatureRequirement === 'FROZEN')) parts.push('ĐÔNG LẠNH ≤ −18°C');
  else if (units.some((unit) => unit?.temperatureRequirement === 'CHILLED')) parts.push('HÀNG MÁT 0–8°C');
  const fragile = units.filter((unit) => unit?.fragile).length;
  if (fragile > 0) parts.push(`${fragile} kiện DỄ VỠ — không chồng`);
  const upright = units.filter((unit) => unit?.keepUpright).length;
  if (upright > 0) parts.push(`${upright} kiện GIỮ THẲNG ĐỨNG`);
  return parts.length > 0 ? parts.join(' · ') : null;
};

/** Cờ của các kiện ở một điểm dừng. */
export const stopCargoFlags = (stop?: { unitSpecs?: Record<string, CargoFlags> | null } | null): CargoFlags[] =>
  stop?.unitSpecs ? Object.values(stop.unitSpecs) : [];
