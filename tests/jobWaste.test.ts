import test from 'node:test';
import assert from 'node:assert/strict';
import { stageWaste, wastePercent } from '../src/erp/lib/jobWaste';

test('each department uses its own input and output', () => {
  assert.equal(stageWaste(100, 90, 'kg', 'kg', 'kg'), 10);
  assert.equal(stageWaste(90, 85, 'kg', 'kg', 'kg'), 5);
  assert.equal(wastePercent(90, 5), 5.56);
});
test('does not infer waste for missing, incompatible or invalid quantities', () => {
  assert.equal(stageWaste(null, 90, 'kg', 'kg', 'kg'), null);
  assert.equal(stageWaste(100, 90, 'kg', 'pcs', 'kg'), null);
  assert.equal(stageWaste(90, 100, 'kg', 'kg', 'kg'), null);
  assert.equal(wastePercent(0, 0), null);
  assert.equal(stageWaste(100, 100, 'kg', 'kg', 'kg'), 0);
});
