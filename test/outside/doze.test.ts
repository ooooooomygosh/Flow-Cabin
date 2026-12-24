import { test } from 'node:test';
import assert from 'node:assert/strict';
import { begin, minutesLeft, share, sink } from '../../src/outside/doze.ts';

const MIN = 60_000;
test('everything sinks evenly and ends in silence', () => {
  let d = begin({ fire: .6, rain: .5 }, 0, 20 * MIN), levels = d.base; assert.equal(share(d, 0), 1);
  for (let t = 0; t <= 20 * MIN; t += 4000) { const n = sink(d, levels, t); assert.ok((n.put.fire ?? 0) <= (levels.fire ?? 0) + 1e-9); d = n; levels = n.put; if (t === 10 * MIN) assert.deepEqual(n.put, { fire: .3, rain: .25 }); }
  assert.deepEqual(levels, { fire: 0, rain: 0 }); assert.equal(share(d, 99 * MIN), 0);
});
test('a hand in between is respected, and still goes out in the end', () => {
  let d = begin({ fire: .6 }, 0, 20 * MIN); d = sink(d, { fire: .6 }, 10 * MIN); assert.equal(d.put.fire, .3);
  const up = sink(d, { fire: .5, waves: .4 }, 10 * MIN); assert.equal(up.put.fire, .5); assert.equal(up.put.waves, .4); assert.equal(sink(up, up.put, 15 * MIN).put.fire, .25);
  const off = sink(d, {}, 10 * MIN); assert.equal(off.put.fire, 0); assert.equal(sink(off, {}, 12 * MIN).put.fire, 0); assert.equal(sink(up, up.put, 20 * MIN).put.waves, 0);
});
test('odd times', () => { const d = begin({ fire: 1 }, 5, 5); assert.equal(share(d, 5), 0); assert.equal(minutesLeft(20 * MIN, 0), 20); assert.equal(minutesLeft(20 * MIN, 19.5 * MIN), 1); assert.equal(minutesLeft(0, MIN), 1); });
