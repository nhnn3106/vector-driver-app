import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';
import { create } from 'zustand';
import { ManifestStop } from '../types';
import { useAuthStore } from '../store/useAuthStore';
import { useTaskStore } from '../store/useTaskStore';
import { manifestApi } from '../api/manifestApi';
import { storageApi } from '../api/storageApi';
import { assertPhotoAvailable, discardPickedPhoto, isDurablePickedPhoto } from '../utils/pickedPhoto';
import { classifyFailure, mayReplayStatus, retryDelayMs } from './retryPolicy';
import { belongsToIdentity, reconcileSnapshot, restoreInterrupted } from './outboxRules';
import { createOutboxPersistence } from './persistence';
import type { CaptureMeta } from '../utils/evidenceStamp';

const STORAGE_KEY = 'vector:driver:outbox:v1';
const ACTIVE = new Set(['PENDING', 'PROCESSING', 'RETRY_WAIT']);

export type OutboxState = 'PENDING' | 'PROCESSING' | 'RETRY_WAIT' | 'FAILED' | 'NEEDS_USER_ACTION' | 'SYNCED';
export type OutboxOperation = 'STATUS' | 'POD';

export interface OutboxRecord {
  id: string;
  idempotencyKey: string;
  userId: string;
  driverId: string;
  manifestId: string;
  stopId: string;
  operationType: OutboxOperation;
  targetStatus: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  stopType: ManifestStop['stopType'];
  notes?: string;
  /** Chỉ có với bản ghi báo giao không thành công (targetStatus FAILED). */
  failureReason?: string;
  /** Kiện không tick (lấy thiếu / giao thiếu) gửi kèm POD. */
  missingUnitIds?: string[];
  missingReason?: string;
  evidenceLocalUri?: string;
  uploadedEvidenceUrl?: string;
  /** Giờ chụp + toạ độ (từ location-service) lúc chụp, để server đóng dấu đúng dù gửi muộn. */
  captureMeta?: CaptureMeta;
  /** URL ảnh đã đóng dấu thông tin (storage-service); đây mới là ảnh gửi kèm điểm dừng. */
  stampedEvidenceUrl?: string;
  state: OutboxState;
  attemptCount: number;
  lastAttemptAt?: number;
  nextRetryAt?: number;
  lastHttpStatus?: number;
  lastError?: string;
  lastServerResponse?: string;
  createdAt: number;
  updatedAt: number;
}

interface OutboxStore {
  records: OutboxRecord[];
  hydrated: boolean;
  online: boolean | null;
  processing: boolean;
  paused: boolean;
  hydrate: () => Promise<void>;
  refreshNetwork: () => Promise<void>;
  setOnline: (online: boolean) => void;
  enqueueStatus: (stop: ManifestStop, status: OutboxRecord['targetStatus'], notes?: string) => Promise<OutboxRecord>;
  enqueuePod: (
    stop: ManifestStop,
    uri: string,
    notes: string,
    capture?: CaptureMeta,
    missing?: { unitIds: string[]; reason?: string },
  ) => Promise<OutboxRecord>;
  enqueueFailure: (stop: ManifestStop, uri: string, failureReason: string, notes?: string, capture?: CaptureMeta) => Promise<OutboxRecord>;
  sync: (forceId?: string) => Promise<void>;
  /** Bỏ hẳn một bản ghi server đã từ chối mà người dùng sẽ gửi lại bằng bản ghi mới. Giữ nguyên ảnh trên máy. */
  discard: (id: string) => Promise<void>;
  pause: (value: boolean) => void;
}

let hydratePromise: Promise<void> | null = null;
const outboxPersistence = createOutboxPersistence<OutboxRecord>(AsyncStorage, STORAGE_KEY);
let workerPromise: Promise<void> | null = null;

function currentIdentity(): { userId: string; driverId: string } | null {
  const auth = useAuthStore.getState();
  return auth.token && auth.driver?.userId && auth.driver?.id
    ? { userId: auth.driver.userId, driverId: auth.driver.id }
    : null;
}

function forCurrentDriver(record: OutboxRecord): boolean {
  return belongsToIdentity(record, currentIdentity());
}

function persist(records: OutboxRecord[]): Promise<void> {
  return outboxPersistence.save(records);
}

function patchRecord(id: string, change: Partial<OutboxRecord>): Promise<void> {
  const records = useOutboxStore.getState().records.map((record) =>
    record.id === id ? { ...record, ...change, updatedAt: Date.now() } : record,
  );
  useOutboxStore.setState({ records });
  return persist(records);
}

function responseText(value: unknown): string | undefined {
  if (value == null) return undefined;
  try { return JSON.stringify(value).slice(0, 500); } catch { return String(value).slice(0, 500); }
}

function httpStatus(error: unknown): number | undefined {
  const candidate = error as { httpStatus?: number; response?: { status?: number } };
  return candidate?.httpStatus ?? candidate?.response?.status;
}

function serverResponse(error: unknown): unknown {
  const candidate = error as { serverResponse?: unknown; response?: { data?: unknown } };
  return candidate?.serverResponse ?? candidate?.response?.data;
}

async function reconcile(record: OutboxRecord): Promise<'READY' | 'SYNCED' | 'CONFLICT'> {
  const manifest = await manifestApi.getManifestById(record.manifestId);
  return reconcileSnapshot(record, manifest);
}

async function markSynced(record: OutboxRecord): Promise<void> {
  await patchRecord(record.id, {
    state: 'SYNCED', nextRetryAt: undefined, lastError: undefined, lastHttpStatus: 200,
  });
  if (record.evidenceLocalUri) discardPickedPhoto(record.evidenceLocalUri);
  if (forCurrentDriver(record)) {
    await useTaskStore.getState().fetchDriverManifests(record.driverId, true);
  }
}

async function processRecord(record: OutboxRecord): Promise<void> {
  if (!forCurrentDriver(record)) return;
  await patchRecord(record.id, {
    state: 'PROCESSING', attemptCount: record.attemptCount + 1,
    lastAttemptAt: Date.now(), lastError: undefined,
  });
  try {
    const before = await reconcile(record);
    if (before === 'SYNCED') return markSynced(record);
    if (before === 'CONFLICT') {
      await patchRecord(record.id, { state: 'NEEDS_USER_ACTION', lastError: 'Server state changed. Review the current route before retrying.' });
      return;
    }
    let evidenceUrl = record.uploadedEvidenceUrl;
    if (record.operationType === 'POD' && !evidenceUrl) {
      if (!record.evidenceLocalUri) throw new Error('Evidence photo is missing. Select another photo.');
      assertPhotoAvailable(record.evidenceLocalUri);
      evidenceUrl = await storageApi.uploadImage(
        record.evidenceLocalUri, `evidence_${record.id}.jpg`, record.stopType, record.idempotencyKey,
      );
      // Persist this before PATCH. A restart after upload resumes at status.
      await patchRecord(record.id, { uploadedEvidenceUrl: evidenceUrl });
    }
    if (record.operationType === 'POD' && evidenceUrl) {
      let stampedUrl = record.stampedEvidenceUrl;
      if (!stampedUrl) {
        stampedUrl = await stampOrKeepOriginal(record, evidenceUrl);
        await patchRecord(record.id, { stampedEvidenceUrl: stampedUrl });
      }
      evidenceUrl = stampedUrl;
    }
    if (!forCurrentDriver(record)) return;
      const result = await manifestApi.updateStopStatus(record.stopId, record.targetStatus, {
        notes: record.notes, evidenceImageUrl: evidenceUrl, failureReason: record.failureReason,
        ...(record.missingUnitIds?.length
          ? { missingUnitIds: record.missingUnitIds, missingReason: record.missingReason }
          : {}),
      }, record.idempotencyKey);
    const confirmed = result?.data;
    if (confirmed?.status !== record.targetStatus && !(record.targetStatus === 'COMPLETED' && confirmed?.status === 'SUCCESS')) {
      throw new Error('The server did not confirm the requested stop status.');
    }
    await markSynced({ ...record, uploadedEvidenceUrl: evidenceUrl });
  } catch (error) {
    const status = httpStatus(error);
    const classification = classifyFailure(status);
    const latest = useOutboxStore.getState().records.find((item) => item.id === record.id);
    if (!latest) return;
    if (classification === 'RECONCILE') {
      try {
        const result = await reconcile(latest);
        if (result === 'SYNCED') return markSynced(latest);
        if (result === 'CONFLICT') {
          await patchRecord(record.id, { state: 'NEEDS_USER_ACTION', lastHttpStatus: status, lastError: 'The server has a newer or conflicting state.', lastServerResponse: responseText(serverResponse(error)) });
          return;
        }
      } catch { /* A failed reconciliation is retried below. */ }
    }
    const missingPhoto = record.operationType === 'POD' && !latest.uploadedEvidenceUrl &&
      !!record.evidenceLocalUri && !fileStillAvailable(record.evidenceLocalUri);
    const action = classification === 'ACTION' || missingPhoto;
    await patchRecord(record.id, {
      state: missingPhoto ? 'NEEDS_USER_ACTION' : action ? 'FAILED' : 'RETRY_WAIT',
      nextRetryAt: action ? undefined : Date.now() + retryDelayMs(latest.attemptCount),
      lastHttpStatus: status,
      lastError: missingPhoto ? 'Evidence photo is no longer on this device. Select a new photo.' : error instanceof Error ? error.message : String(error),
      lastServerResponse: responseText(serverResponse(error)),
    });
  }
}

/**
 * Đóng dấu ảnh ở storage-service. Lỗi tạm (mạng, 5xx, 503 máy chủ bận) thì ném
 * ra để outbox thử lại; 409 để luồng đối chiếu xử lý. Server từ chối hẳn ảnh
 * (4xx khác, vd ảnh hỏng không giải mã được) thì gửi ảnh gốc, không chặn tài
 * xế hoàn tất điểm dừng chỉ vì không vẽ được chữ.
 */
async function stampOrKeepOriginal(record: OutboxRecord, originalUrl: string): Promise<string> {
  try {
    return await storageApi.stampEvidence({
      fileUrl: originalUrl,
      manifestId: record.manifestId,
      stopId: record.stopId,
      capture: record.captureMeta,
      failedDelivery: record.targetStatus === 'FAILED',
    });
  } catch (error) {
    const status = httpStatus(error);
    if (classifyFailure(status) === 'ACTION' && status !== 401) {
      console.warn(`[outbox] Evidence stamp rejected (${status}); sending the original photo.`);
      return originalUrl;
    }
    throw error;
  }
}

function fileStillAvailable(uri: string): boolean {
  try { assertPhotoAvailable(uri); return true; } catch { return false; }
}

export const useOutboxStore = create<OutboxStore>((set, get) => ({
  records: [], hydrated: false, online: null, processing: false, paused: false,
  hydrate: async () => {
    if (get().hydrated) return;
    if (!hydratePromise) hydratePromise = (async () => {
      const records = await outboxPersistence.read();
      const restored = restoreInterrupted(records) as OutboxRecord[];
      set({ records: restored, hydrated: true });
      if (records.some((record) => record.state === 'PROCESSING')) await persist(restored);
    })().finally(() => { hydratePromise = null; });
    return hydratePromise;
  },
  refreshNetwork: async () => {
    const state = await Network.getNetworkStateAsync();
    set({ online: state.isConnected !== false && state.isInternetReachable !== false });
  },
  setOnline: (online) => set({ online }),
  enqueueStatus: async (stop, status, notes) => {
    if (!mayReplayStatus(status)) throw new Error('ARRIVED must be confirmed online with fresh GPS.');
    await get().hydrate();
    const identity = currentIdentity();
    if (!identity) throw new Error('Sign in as a driver before updating a stop.');
    const existing = get().records.find((record) => record.stopId === stop.id &&
      record.userId === identity.userId && record.driverId === identity.driverId &&
      record.targetStatus === status && record.operationType === 'STATUS' && ACTIVE.has(record.state));
    if (existing) return existing;
    const now = Date.now();
    const id = Crypto.randomUUID();
    const record: OutboxRecord = {
      id, idempotencyKey: id, ...identity, manifestId: stop.manifestId, stopId: stop.id,
      operationType: 'STATUS', targetStatus: status, stopType: stop.stopType, notes,
      state: 'PENDING', attemptCount: 0, createdAt: now, updatedAt: now,
    };
    const records = [...get().records, record];
    set({ records });
    await persist(records);
    void get().sync();
    return record;
  },
  enqueuePod: async (stop, uri, notes, capture, missing) => {
    await get().hydrate();
    if (stop.status !== 'ARRIVED') throw new Error('Confirm ARRIVED online before recording POD.');
    const identity = currentIdentity();
    if (!identity) throw new Error('Sign in as a driver before submitting evidence.');
    if (!isDurablePickedPhoto(uri)) throw new Error('A durable local evidence photo is required.');
    assertPhotoAvailable(uri);
    const existing = get().records.find((record) => record.stopId === stop.id &&
      record.userId === identity.userId && record.driverId === identity.driverId &&
      record.operationType === 'POD' && ACTIVE.has(record.state));
    if (existing) return existing;
    const missingEvidence = get().records.find((record) => record.stopId === stop.id &&
      record.userId === identity.userId && record.driverId === identity.driverId &&
      record.operationType === 'POD' && record.state === 'NEEDS_USER_ACTION' &&
      !record.uploadedEvidenceUrl && record.lastError?.includes('Evidence photo'));
    if (missingEvidence) {
      await patchRecord(missingEvidence.id, {
        evidenceLocalUri: uri, captureMeta: capture, stampedEvidenceUrl: undefined, state: 'PENDING', nextRetryAt: undefined,
        lastError: undefined, lastHttpStatus: undefined,
      });
      void get().sync();
      return get().records.find((record) => record.id === missingEvidence.id)!;
    }
    const now = Date.now();
    const id = Crypto.randomUUID();
    const record: OutboxRecord = {
      id, idempotencyKey: id, ...identity, manifestId: stop.manifestId, stopId: stop.id,
      operationType: 'POD', targetStatus: 'COMPLETED', stopType: stop.stopType,
      notes, evidenceLocalUri: uri,
      ...(missing?.unitIds.length ? { missingUnitIds: missing.unitIds, missingReason: missing.reason } : {}), captureMeta: capture, state: 'PENDING', attemptCount: 0, createdAt: now, updatedAt: now,
    };
    const records = [...get().records, record];
    set({ records });
    await persist(records);
    void get().sync();
    return record;
  },
  // Giao không thành công: như POD (ảnh hiện trường upload trước, rồi mới PATCH)
  // nhưng đích là FAILED kèm lý do. Server tự chèn điểm hoàn hàng về chỗ lấy.
  enqueueFailure: async (stop, uri, failureReason, notes, capture) => {
    await get().hydrate();
    if (stop.stopType !== 'DELIVERY') throw new Error('Chỉ báo giao không thành công ở điểm giao hàng.');
    if (stop.status !== 'ARRIVED') throw new Error('Xác nhận đã đến điểm giao trước khi báo không giao được.');
    const identity = currentIdentity();
    if (!identity) throw new Error('Sign in as a driver before submitting evidence.');
    if (!isDurablePickedPhoto(uri)) throw new Error('A durable local evidence photo is required.');
    assertPhotoAvailable(uri);
    const existing = get().records.find((record) => record.stopId === stop.id &&
      record.userId === identity.userId && record.driverId === identity.driverId &&
      record.operationType === 'POD' && ACTIVE.has(record.state));
    if (existing) return existing;
    const now = Date.now();
    const id = Crypto.randomUUID();
    const record: OutboxRecord = {
      id, idempotencyKey: id, ...identity, manifestId: stop.manifestId, stopId: stop.id,
      operationType: 'POD', targetStatus: 'FAILED', stopType: stop.stopType,
      notes, failureReason, evidenceLocalUri: uri, captureMeta: capture, state: 'PENDING', attemptCount: 0, createdAt: now, updatedAt: now,
    };
    const records = [...get().records, record];
    set({ records });
    await persist(records);
    void get().sync();
    return record;
  },
  sync: async (forceId) => {
    await get().hydrate();
    if (workerPromise) return workerPromise;
    workerPromise = (async () => {
      if (get().paused) return;
      await get().refreshNetwork();
      if (get().online === false || !currentIdentity()) return;
      set({ processing: true });
      try {
        const due = get().records.filter((record) => forCurrentDriver(record) &&
          (record.id === forceId || (ACTIVE.has(record.state) && (record.nextRetryAt ?? 0) <= Date.now())))
          .sort((a, b) => a.createdAt - b.createdAt);
        for (const record of due) {
          if (!currentIdentity() || get().online === false || get().paused) break;
          if (record.state === 'SYNCED' || record.state === 'NEEDS_USER_ACTION') continue;
          await processRecord(record);
        }
      } finally { set({ processing: false }); }
    })().finally(() => { workerPromise = null; });
    return workerPromise;
  },
  discard: async (id) => {
    const records = get().records.filter((record) => record.id !== id);
    set({ records });
    await persist(records);
  },
  pause: (paused) => { set({ paused }); if (!paused) void get().sync(); },
}));
