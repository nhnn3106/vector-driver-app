/**
 * Gộp tên kiện hàng của một điểm dừng thành một dòng ngắn, VD
 * ["Áo thun", "Áo thun", "Giày"] -> "Áo thun ×2 · Giày".
 */
export const summarizePackageNames = (names?: string[] | null): string | null => {
  if (!Array.isArray(names) || names.length === 0) return null;
  const counts = new Map<string, number>();
  for (const name of names) {
    const trimmed = name?.trim();
    if (trimmed) counts.set(trimmed, (counts.get(trimmed) || 0) + 1);
  }
  if (counts.size === 0) return null;
  return [...counts.entries()]
    .map(([name, count]) => (count > 1 ? `${name} ×${count}` : name))
    .join(' · ');
};
