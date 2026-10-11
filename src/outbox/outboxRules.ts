export type ReconcileDecision = 'READY' | 'SYNCED' | 'CONFLICT';

type Snapshot = {
  driverId: string | null;
  status: string;
  stops?: { id: string; status: string; evidenceImageUrl?: string | null }[];
};

type Operation = {
  driverId: string;
  stopId: string;
  targetStatus: string;
  operationType: 'STATUS' | 'POD';
  uploadedEvidenceUrl?: string;
};

export function reconcileSnapshot(operation: Operation, manifest: Snapshot): ReconcileDecision {
  if (manifest.driverId !== operation.driverId) return 'CONFLICT';
  const stop = manifest.stops?.find((item) => item.id === operation.stopId);
  if (!stop) return 'CONFLICT';
  if (stop.status === operation.targetStatus || (operation.targetStatus === 'COMPLETED' && stop.status === 'SUCCESS')) {
    if (operation.operationType === 'POD') {
      return operation.uploadedEvidenceUrl && stop.evidenceImageUrl === operation.uploadedEvidenceUrl ? 'SYNCED' : 'CONFLICT';
    }
    return 'SYNCED';
  }
  if (!['ASSIGNED', 'IN_PROGRESS'].includes(manifest.status)) return 'CONFLICT';
  if (['SUCCESS', 'COMPLETED', 'FAILED', 'CANCELED'].includes(stop.status)) return 'CONFLICT';
  if (operation.operationType === 'POD' && stop.status !== 'ARRIVED') return 'CONFLICT';
  return 'READY';
}

export function restoreInterrupted<T extends { state: string }>(records: T[]): T[] {
  return records.map((record) => record.state === 'PROCESSING' ? { ...record, state: 'PENDING' } : record);
}

export function belongsToIdentity(record: { userId: string; driverId: string }, identity: { userId: string; driverId: string } | null): boolean {
  return !!identity && record.userId === identity.userId && record.driverId === identity.driverId;
}
