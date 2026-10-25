import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REJECTION_NOTE_MAX_LENGTH, validateRejectionReason } from './rejectionReason';

test('code without note is sent without reasonNote', () => {
  assert.deepEqual(validateRejectionReason('PICKUP_TOO_FAR', '   '), {
    ok: true,
    value: { reasonCode: 'PICKUP_TOO_FAR' },
  });
});

test('note is trimmed', () => {
  assert.deepEqual(validateRejectionReason('UNSPECIFIED', '  kẹt xe  '), {
    ok: true,
    value: { reasonCode: 'UNSPECIFIED', reasonNote: 'kẹt xe' },
  });
});

test('OTHER requires a note', () => {
  assert.equal(validateRejectionReason('OTHER', '  ').ok, false);
  assert.equal(validateRejectionReason('OTHER', 'xe hỏng').ok, true);
});

test('note longer than 500 characters is rejected', () => {
  assert.equal(validateRejectionReason('OTHER', 'a'.repeat(REJECTION_NOTE_MAX_LENGTH)).ok, true);
  assert.equal(validateRejectionReason('OTHER', 'a'.repeat(REJECTION_NOTE_MAX_LENGTH + 1)).ok, false);
});

test('unknown code is rejected', () => {
  assert.equal(validateRejectionReason('NOPE' as never, '').ok, false);
});
