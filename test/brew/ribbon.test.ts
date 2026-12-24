import test from 'node:test';
import assert from 'node:assert/strict';
import { EVERY, FOOT, LASTS, SWAY, THICK, TIP, puffs, slice } from '../../src/rooms/brew/ribbon.ts';

test('steam leaves the rim in one place, narrow, and is gone at the tip', () => {
  for (let t = 0; t < 40; t += .37) for (const n of [0, 1]) {
    const a = slice(0, t, n), z = slice(1, t, n); assert.equal(Math.abs(a.x), 0); assert.ok(a.w <= FOOT && a.w > FOOT * .5); assert.ok(a.a > THICK * .6, 'no gap over the rim'); assert.equal(z.a, 0); assert.ok(z.w <= TIP);
    for (let h = 0, last = 0; h <= 1; h += .02) { const s = slice(h, t, n); assert.ok(Math.abs(s.x) <= SWAY * 1.1); assert.ok(Math.abs(s.x - last) < 3, 'no kink'); last = s.x; }
  }
});
test('a puff is one cloud that rises and comes apart before the next one', () => { assert.ok(LASTS < EVERY); assert.equal(puffs(-1, 2).length, 0); assert.equal(puffs(LASTS, 2).length, 0); const a = puffs(.2, 2), b = puffs(1.2, 2); assert.ok(b[0].y < a[0].y - 10); assert.ok(b[0].r > a[0].r); assert.ok(puffs(LASTS - .05, 2)[0].a < .02); });
