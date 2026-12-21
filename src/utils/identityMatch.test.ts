import assert from 'node:assert/strict';
import { test } from 'node:test';
import { identityMismatch, ownerMismatchWarning, sameBirthDate, sameName } from './identityMatch';

test('họ tên: bỏ qua hoa/thường và khoảng trắng, phân biệt dấu', () => {
  assert.equal(sameName('PHẠM QUANG VINH', 'Phạm Quang Vinh'), true);
  assert.equal(sameName('  PHẠM   QUANG VINH ', 'PHẠM QUANG VINH'), true);
  assert.equal(sameName('PHA\u0323M QUANG VINH', 'PHẠM QUANG VINH'), true); // NFD
  assert.equal(sameName('LÊ THỊ THU HÀ', 'LÊ THỊ THU HẠ'), false);
  assert.equal(sameName('', ''), false);
  assert.equal(sameName(null, 'PHẠM QUANG VINH'), false);
});

test('ngày sinh: so theo ngày thật', () => {
  assert.equal(sameBirthDate('5/1/1990', '05/01/1990'), true);
  assert.equal(sameBirthDate('14/03/1991', '13/03/1991'), false);
  assert.equal(sameBirthDate('31/02/1990', '31/02/1990'), false);
});

test('CCCD và GPLX cùng người thì không báo lỗi', () => {
  assert.equal(identityMismatch(
    { fullName: 'PHẠM QUANG VINH', dateOfBirth: '14/03/1991' },
    { fullName: 'PHẠM QUANG VINH', dateOfBirth: '14/03/1991' }), null);
});

test('khác người thì báo lỗi nêu rõ lệch họ tên hay ngày sinh', () => {
  const byName = identityMismatch(
    { fullName: 'PHẠM QUANG VINH', dateOfBirth: '14/03/1991' },
    { fullName: 'BÙI ĐỨC THẮNG', dateOfBirth: '14/03/1991' });
  assert.ok(byName?.startsWith('Họ tên trên CCCD'));
  const byBirth = identityMismatch(
    { fullName: 'PHẠM QUANG VINH', dateOfBirth: '14/03/1991' },
    { fullName: 'PHẠM QUANG VINH', dateOfBirth: '14/03/1992' });
  assert.ok(byBirth?.startsWith('Ngày sinh trên CCCD'));
});

test('thiếu dữ liệu một bên thì không chặn (tài xế còn tự nhập tay)', () => {
  assert.equal(identityMismatch({ fullName: 'A', dateOfBirth: '' }, { fullName: 'B', dateOfBirth: '01/01/1990' }), null);
  assert.equal(identityMismatch(null, { fullName: 'B', dateOfBirth: '01/01/1990' }), null);
});

test('chủ xe khác tài xế chỉ là cảnh báo', () => {
  assert.equal(ownerMismatchWarning('Phạm Quang Vinh', 'PHẠM QUANG VINH'), null);
  assert.equal(ownerMismatchWarning('', 'PHẠM QUANG VINH'), null);
  assert.ok(ownerMismatchWarning('Công ty TNHH ABC', 'PHẠM QUANG VINH')?.includes('khác họ tên'));
});
