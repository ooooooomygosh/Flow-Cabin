import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minutesLeft, share } from '../../src/outside/doze.ts';

const MIN = 60_000;
test('for a long time nothing happens, and then everything sinks', () => {
  for (const m of [0, 5, 20, 24]) assert.equal(share(0, 30 * MIN, m * MIN), 1, `minute ${m}`); assert.equal(share(0, 30 * MIN, 27 * MIN), .5); assert.equal(share(0, 30 * MIN, 30 * MIN), 0); assert.equal(share(0, 30 * MIN, 99 * MIN), 0);
  let last = 1; for (let t = 24 * MIN; t <= 30 * MIN; t += 2000) { const s = share(0, 30 * MIN, t); assert.ok(s <= last && last - s < .01, 'no step anyone could hear'); last = s; }
});
test('odd times', () => { assert.equal(share(5, 5, 5), 0); assert.equal(share(0, 2 * MIN, .5 * MIN), 1); assert.equal(minutesLeft(20 * MIN, 0), 20); assert.equal(minutesLeft(20 * MIN, 19.5 * MIN), 1); assert.equal(minutesLeft(0, MIN), 1); });
