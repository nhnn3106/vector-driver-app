import { ManifestAddonOfferStop, ManifestStop } from '../types';

export type StopChange = 'NEW' | 'MOVED' | 'SAME';

export interface DiffedStop {
  stop: ManifestAddonOfferStop;
  change: StopChange;
  /** Vị trí (1-based) trong tuyến đang chạy; null với stop mới. */
  oldPosition: number | null;
  /** Vị trí (1-based) trong tuyến đề xuất. */
  newPosition: number;
}

export interface RouteDiff {
  stops: DiffedStop[];
  /** Điểm đang đi tới (đầu tuyến) sẽ khác đi. */
  firstStopChanged: boolean;
  /** Thứ tự tương đối của các stop cũ có thay đổi. */
  reordered: boolean;
}

const OPEN_STATUSES = ['PENDING', 'IN_PROGRESS', 'ARRIVED'];

const openStopsInOrder = (stops?: ManifestStop[] | null): ManifestStop[] =>
  [...(stops || [])]
    .filter((stop) => OPEN_STATUSES.includes(stop.status))
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

/**
 * So tuyến đề xuất của một add-on offer với các điểm dừng chưa xong hiện tại.
 * Khớp theo stopId. Một stop cũ chỉ tính là MOVED khi thứ tự tương đối của nó
 * giữa các stop cũ đổi — chèn thêm stop mới phía trước không làm mọi stop cũ
 * thành "đã dời".
 */
export function diffRoute(
  currentStops: ManifestStop[] | null | undefined,
  proposedStops: ManifestAddonOfferStop[] | null | undefined,
): RouteDiff {
  const current = openStopsInOrder(currentStops);
  const currentPosition = new Map<string, number>();
  current.forEach((stop, index) => currentPosition.set(stop.id, index + 1));

  const proposed = [...(proposedStops || [])].sort((a, b) => a.sequence - b.sequence);
  const isExisting = (stop: ManifestAddonOfferStop) =>
    !!stop.stopId && currentPosition.has(stop.stopId) && !stop.isNew;

  let oldRank = 0;
  let newRank = 0;
  const oldRankById = new Map<string, number>();
  current.forEach((stop) => oldRankById.set(stop.id, ++oldRank));
  const newRankById = new Map<string, number>();
  proposed.filter(isExisting).forEach((stop) => newRankById.set(stop.stopId!, ++newRank));

  const stops: DiffedStop[] = proposed.map((stop, index) => {
    const newPosition = index + 1;
    if (!isExisting(stop)) {
      return { stop, change: 'NEW', oldPosition: null, newPosition };
    }
    const moved = oldRankById.get(stop.stopId!) !== newRankById.get(stop.stopId!);
    return {
      stop,
      change: moved ? 'MOVED' : 'SAME',
      oldPosition: currentPosition.get(stop.stopId!) ?? null,
      newPosition,
    };
  });

  const first = proposed[0];
  const firstStopChanged =
    !!first && (current.length === 0 ? false : !isExisting(first) || first.stopId !== current[0].id);

  return {
    stops,
    firstStopChanged,
    reordered: stops.some((item) => item.change === 'MOVED'),
  };
}

export interface RouteChange {
  newStopIds: string[];
  movedStopIds: string[];
}

/**
 * So hai bản của cùng một manifest (trước/sau khi nhận add-on): stop nào mới
 * xuất hiện và stop cũ nào bị đổi thứ tự tương đối.
 */
export function computeRouteChange(
  previousStops: ManifestStop[] | null | undefined,
  nextStops: ManifestStop[] | null | undefined,
): RouteChange {
  const previous = openStopsInOrder(previousStops);
  const next = openStopsInOrder(nextStops);
  const previousIds = new Set(previous.map((stop) => stop.id));

  const oldRank = new Map<string, number>();
  previous.forEach((stop, index) => oldRank.set(stop.id, index));
  const survivors = next.filter((stop) => previousIds.has(stop.id));
  const newRank = new Map<string, number>();
  survivors.forEach((stop, index) => newRank.set(stop.id, index));

  // Một stop cũ đã xong/không còn mở thì không có trong survivors và không được tính là dời.
  const movedStopIds = survivors
    .filter((stop) => {
      const before = [...oldRank.keys()].filter((id) => newRank.has(id)).indexOf(stop.id);
      return before !== newRank.get(stop.id);
    })
    .map((stop) => stop.id);

  return {
    newStopIds: next.filter((stop) => !previousIds.has(stop.id)).map((stop) => stop.id),
    movedStopIds,
  };
}
