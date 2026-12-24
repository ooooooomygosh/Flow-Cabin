import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BURNS, CATCH, FALL, LOW, NIGHT, PLACES, burst, caught, covered, fuller, heat, height, lay, left, type Log } from '../../src/rooms/rest/embers.ts';

test('silent it burns low, louder means higher', () => { assert.equal(height(0), LOW); let last = 0; for (let v = 0; v <= 1; v += .05) { assert.ok(height(v) >= last); last = height(v); } assert.ok(height(1) < 1.2); });
test('a log catches, helps for a while and is gone', () => {
  const l: Log = { at: 1000, place: 0 }; assert.equal(heat(l, 1000), 0); assert.ok(heat(l, 1000 + FALL + 900) > .9); assert.ok(heat(l, 1000 + BURNS / 2) < heat(l, 6000)); assert.equal(heat(l, 1000 + FALL + BURNS), 0);
  assert.equal(burst([l], 1000), 0); assert.ok(burst([l], 1000 + FALL) > .99); assert.equal(burst([l], 5000), 0); assert.ok(fuller(Array(9).fill(l), 4000) <= .46);
});
test('the pile holds three and never two in one place', () => { let p: Log[] = []; for (let i = 0; i < 12; i++) { p = lay(p, i * 900); assert.ok(p.length <= PLACES); assert.equal(new Set(p.map((x) => x.place)).size, p.length); assert.equal(p.at(-1)!.at, i * 900); } assert.equal(lay(p, 1e7).length, 1); });
test('over a stretch of work it burns down to a few flames, never up again and never out', () => { assert.equal(left(null), 1); assert.equal(left(0), 1); let last = 2; for (let k = 0; k <= 1; k += .02) { const h = height(.55, left(k)); assert.ok(h < last); last = h; } assert.ok(last > .2 && last < height(.55) * .55, String(last)); });
test('only sleep takes the fire itself away', () => { assert.equal(height(0, 0), 0); let last = 1; for (let k = 1; k >= 0; k -= .05) { const h = height(0, k); assert.ok(h <= last && h >= 0); last = h; } assert.ok(height(.5, .5) > height(0, .5)); });
test('coming in, it catches; gone out, it stays out for the night', () => { assert.equal(caught(0), 0); assert.equal(caught(CATCH), 1); assert.equal(caught(9e9), 1); assert.ok(caught(CATCH / 2) > .4); assert.equal(covered(null, 5), false); assert.equal(covered(1000, 2000), true); assert.equal(covered(1000, 1000 + NIGHT), false); });
