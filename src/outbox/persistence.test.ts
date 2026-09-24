import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOutboxPersistence } from './persistence';
import { restoreInterrupted } from './outboxRules';

test('outbox persists and restores an interrupted POD with its uploaded URL', async () => {
  const values = new Map<string, string>();
  const storage = {
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) { values.set(key, value); },
  };
  const first = createOutboxPersistence<{ id: string; state: string; uploadedEvidenceUrl?: string }>(storage, 'outbox');
  await first.save([{ id: 'operation-1', state: 'PROCESSING', uploadedEvidenceUrl: 'https://example.test/evidence.jpg' }]);
  const afterRestart = createOutboxPersistence<{ id: string; state: string; uploadedEvidenceUrl?: string }>(storage, 'outbox');
  assert.deepEqual(restoreInterrupted(await afterRestart.read()), [
    { id: 'operation-1', state: 'PENDING', uploadedEvidenceUrl: 'https://example.test/evidence.jpg' },
  ]);
});

test('outbox serializes writes so an older snapshot cannot overwrite a newer one', async () => {
  const values = new Map<string, string>();
  const storage = {
    async getItem(key: string) { return values.get(key) ?? null; },
    async setItem(key: string, value: string) {
      if (value.includes('PENDING')) await new Promise((resolve) => setTimeout(resolve, 20));
      values.set(key, value);
    },
  };
  const outbox = createOutboxPersistence<{ state: string }>(storage, 'outbox');
  await Promise.all([outbox.save([{ state: 'PENDING' }]), outbox.save([{ state: 'SYNCED' }])]);
  assert.deepEqual(await outbox.read(), [{ state: 'SYNCED' }]);
});
