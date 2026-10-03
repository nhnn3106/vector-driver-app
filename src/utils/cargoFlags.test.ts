import test from 'node:test';
import assert from 'node:assert/strict';
import { stopCargoFlags, summarizeCargoFlags } from './cargoFlags';

test('tóm tắt hàng lạnh + dễ vỡ + giữ thẳng đứng', () => {
  assert.equal(
    summarizeCargoFlags([
      { temperatureRequirement: 'FROZEN', fragile: true },
      { temperatureRequirement: 'FROZEN', keepUpright: true },
    ]),
    'ĐÔNG LẠNH ≤ −18°C · 1 kiện DỄ VỠ — không chồng · 1 kiện GIỮ THẲNG ĐỨNG',
  );
  assert.equal(summarizeCargoFlags([{ temperatureRequirement: 'CHILLED' }]), 'HÀNG MÁT 0–8°C');
});

test('hàng thường hoặc không có dữ liệu thì không hiện gì', () => {
  assert.equal(summarizeCargoFlags([{ temperatureRequirement: 'AMBIENT' }]), null);
  assert.equal(summarizeCargoFlags(undefined), null);
  assert.deepEqual(stopCargoFlags({ unitSpecs: null }), []);
  assert.deepEqual(stopCargoFlags({ unitSpecs: { u1: { fragile: true } } }), [{ fragile: true }]);
});
