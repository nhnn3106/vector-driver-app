import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AxiosError } from 'axios';
import { isExpiredDocumentError, isWrongDocumentTypeError } from './documentScanError';

const http422 = (data: unknown) =>
  new AxiosError('422', 'ERR_BAD_REQUEST', undefined, undefined, { status: 422, data, statusText: '', headers: {}, config: {} as never });

test('422 sai loại giấy tờ: nhận ra bằng code, không bị nhầm là hết hạn', () => {
  const err = http422({ status: 422, message: 'Ảnh này là GPLX', data: { code: 'WRONG_DOCUMENT_TYPE', expected: 'NATIONAL_ID_FRONT', detected: 'DRIVER_LICENSE' } });
  assert.equal(isWrongDocumentTypeError(err), true);
  assert.equal(isExpiredDocumentError(err), false);
});

test('422 hết hạn có data nhưng không có code sai loại', () => {
  const err = http422({ status: 422, message: 'GPLX đã hết hạn', data: { fullName: 'A', expiryDate: '31/08/2026' } });
  assert.equal(isExpiredDocumentError(err), true);
  assert.equal(isWrongDocumentTypeError(err), false);
});

test('422 không đọc rõ ảnh (không có data) và lỗi khác không phải hai loại trên', () => {
  assert.equal(isExpiredDocumentError(http422({ status: 422, message: 'Không đọc rõ' })), false);
  assert.equal(isWrongDocumentTypeError(http422({ status: 422, message: 'Không đọc rõ' })), false);
  assert.equal(isWrongDocumentTypeError(new Error('mạng lỗi')), false);
  assert.equal(isExpiredDocumentError(undefined), false);
});
