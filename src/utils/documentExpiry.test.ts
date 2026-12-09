import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentExpiryProblem, expiredDocumentWarning, isDocumentExpired, parseDocumentExpiry } from './documentExpiry';

const NOW = new Date(2026, 9, 23, 15, 0);

test('đọc được các kiểu ngày in trên giấy tờ', () => {
  for (const raw of ['05/01/2030', '5/1/2030', '05-01-2030', '2030-01-05']) {
    const parsed = parseDocumentExpiry(raw);
    assert.equal(parsed.kind, 'date', raw);
    assert.equal(parsed.kind === 'date' && parsed.text, '05/01/2030');
  }
  assert.equal(parseDocumentExpiry('Không thời hạn').kind, 'none');
  assert.equal(parseDocumentExpiry('31/02/2030').kind, 'invalid');
  assert.equal(parseDocumentExpiry('').kind, 'invalid');
});

test('giấy tờ còn giá trị hết ngày ghi trên giấy', () => {
  assert.equal(isDocumentExpired(parseDocumentExpiry('23/10/2026'), NOW), false);
  assert.equal(isDocumentExpired(parseDocumentExpiry('22/10/2026'), NOW), true);
  assert.equal(isDocumentExpired(parseDocumentExpiry('Không thời hạn'), NOW), false);
});

test('báo lỗi cho ô hạn GPLX / đăng kiểm', () => {
  assert.equal(documentExpiryProblem('01/01/2030', 'GPLX', true, NOW), null);
  assert.equal(documentExpiryProblem('Không thời hạn', 'GPLX', true, NOW), null);
  assert.match(documentExpiryProblem('Không thời hạn', 'đăng kiểm', false, NOW) ?? '', /dd\/mm\/yyyy/);
  assert.equal(documentExpiryProblem('1/10/2026', 'GPLX', true, NOW), 'GPLX đã hết hạn (hạn đến ngày 01/10/2026).');
  // Đăng kiểm hết hạn không chặn, chỉ cảnh báo; sai định dạng vẫn là lỗi.
  assert.equal(documentExpiryProblem('1/10/2026', 'đăng kiểm', false, NOW, false), null);
  assert.match(documentExpiryProblem('abc', 'đăng kiểm', false, NOW, false) ?? '', /dd\/mm\/yyyy/);
  assert.match(expiredDocumentWarning('1/10/2026', 'đăng kiểm', NOW) ?? '', /Đăng kiểm đã hết hạn.*vẫn được tự điền/);
  assert.equal(expiredDocumentWarning('01/01/2030', 'đăng kiểm', NOW), null);
  assert.match(documentExpiryProblem('', 'GPLX', true, NOW) ?? '', /Vui lòng nhập hạn GPLX/);
});
