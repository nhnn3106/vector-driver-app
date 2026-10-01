import test from 'node:test';
import assert from 'node:assert/strict';
import { belongsToIdentity, reconcileSnapshot, restoreInterrupted } from './outboxRules';
import { classifyFailure, mayReplayStatus, retryDelayMs } from './retryPolicy';

const manifest = (status: string, evidenceImageUrl?: string) => ({
  driverId: 'driver-a', status: 'IN_PROGRESS',
  stops: [{ id: 'stop-1', status, evidenceImageUrl }],
});
const pod = { driverId: 'driver-a', stopId: 'stop-1', targetStatus: 'COMPLETED', operationType: 'POD' as const };

test('ARRIVED is never a replayable status', () => {
  assert.equal(mayReplayStatus('ARRIVED'), false);
  assert.equal(mayReplayStatus('IN_PROGRESS'), true);
  assert.equal(mayReplayStatus('FAILED'), true);
});

test('restore after restart requeues interrupted work and keeps uploaded URL', () => {
  const restored = restoreInterrupted([{ state: 'PROCESSING', uploadedEvidenceUrl: 'https://evidence.test/a' }]);
  assert.deepEqual(restored, [{ state: 'PENDING', uploadedEvidenceUrl: 'https://evidence.test/a' }]);
});

test('only the exact IAM user and Fleet driver may replay', () => {
  const record = { userId: 'user-a', driverId: 'driver-a' };
  assert.equal(belongsToIdentity(record, { userId: 'user-a', driverId: 'driver-a' }), true);
  assert.equal(belongsToIdentity(record, { userId: 'user-b', driverId: 'driver-a' }), false);
  assert.equal(belongsToIdentity(record, { userId: 'user-a', driverId: 'driver-b' }), false);
  assert.equal(belongsToIdentity(record, null), false);
});

test('POD resumes after upload only while stop is still ARRIVED', () => {
  assert.equal(reconcileSnapshot({ ...pod, uploadedEvidenceUrl: 'https://evidence.test/a' }, manifest('ARRIVED')), 'READY');
  assert.equal(reconcileSnapshot(pod, manifest('CANCELED')), 'CONFLICT');
  assert.equal(reconcileSnapshot(pod, manifest('FAILED')), 'CONFLICT');
});

test('duplicate POD is synced only when server kept the same evidence', () => {
  const operation = { ...pod, uploadedEvidenceUrl: 'https://evidence.test/a' };
  assert.equal(reconcileSnapshot(operation, manifest('COMPLETED', 'https://evidence.test/a')), 'SYNCED');
  assert.equal(reconcileSnapshot(operation, manifest('COMPLETED', 'https://evidence.test/b')), 'CONFLICT');
});

test('a newer or foreign manifest cannot be overwritten', () => {
  const operation = { ...pod, uploadedEvidenceUrl: 'https://evidence.test/a' };
  assert.equal(reconcileSnapshot(operation, { ...manifest('ARRIVED'), driverId: 'driver-b' }), 'CONFLICT');
  assert.equal(reconcileSnapshot(operation, { ...manifest('ARRIVED'), status: 'CANCELED' }), 'CONFLICT');
});

test('retry policy distinguishes transient, conflict, and permanent errors', () => {
  assert.equal(classifyFailure(undefined), 'RETRY');
  assert.equal(classifyFailure(503), 'RETRY');
  assert.equal(classifyFailure(409), 'RECONCILE');
  assert.equal(classifyFailure(400), 'ACTION');
  assert.equal(classifyFailure(401), 'ACTION');
  assert.equal(classifyFailure(403), 'ACTION');
  assert.equal(retryDelayMs(1), 2_000);
  assert.equal(retryDelayMs(2), 4_000);
  assert.equal(retryDelayMs(20), 300_000);
});

test('a failed-delivery report replays like POD: synced only with the same scene photo', () => {
  const failure = { ...pod, targetStatus: 'FAILED', uploadedEvidenceUrl: 'https://evidence.test/door' };
  assert.equal(reconcileSnapshot(failure, manifest('ARRIVED')), 'READY');
  assert.equal(reconcileSnapshot(failure, manifest('FAILED', 'https://evidence.test/door')), 'SYNCED');
  assert.equal(reconcileSnapshot(failure, manifest('FAILED', 'https://evidence.test/other')), 'CONFLICT');
  assert.equal(reconcileSnapshot(failure, manifest('IN_PROGRESS')), 'CONFLICT');
  assert.equal(reconcileSnapshot(failure, manifest('COMPLETED')), 'CONFLICT');
});
