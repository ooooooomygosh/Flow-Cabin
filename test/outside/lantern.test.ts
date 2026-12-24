import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATCHES, SMOKES, WARMS, settled, wick } from '../../src/rooms/rest/wick.ts';

test('the wick catches first, blue, and then the paper warms', () => {
  assert.deepEqual(wick(true, 0), { flame: 0, blue: 1, warm: 0, smoke: null }); const a = wick(true, CATCHES); assert.equal(a.flame, 1); assert.equal(a.warm, 0); const z = wick(true, CATCHES + WARMS); assert.equal(z.warm, 1); assert.equal(z.blue, 0); assert.ok(settled(true, CATCHES + WARMS + 1)); assert.ok(!settled(true, CATCHES));
  for (let t = 0, w = 0; t < 900; t += 20) { const k = wick(true, t); assert.ok(k.warm >= w); w = k.warm; }
});
test('put out it smokes for a moment and stays cold', () => { assert.equal(wick(false, 0).flame, 1); assert.equal(wick(false, 300).flame, 0); assert.ok(wick(false, 300).smoke! > 0); assert.equal(wick(false, 60 + SMOKES).smoke, null); assert.deepEqual(wick(false, 1e6), { flame: 0, blue: 0, warm: 0, smoke: null }); assert.ok(settled(false, 1e6)); });
