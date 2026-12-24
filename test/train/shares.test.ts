import assert from 'node:assert/strict';
import test from 'node:test';
import { gainAt, shares, type Look } from '../../src/rooms/train/shares.ts';

const rest: Look = { from: 'dusk', to: 'dusk', out: 1, white: false, year: 0, dark: 0 }, sum = (l: Look) => shares(l).reduce((a, p) => a + p.share, 0);
test('at rest the station is one picture', () => {
  assert.deepEqual(shares(rest), [{ light: 'dusk', white: false, out: false, share: 1 }]); assert.deepEqual(shares({ ...rest, dark: 1 }), [{ light: 'dusk', white: false, out: true, share: 1 }]);
  assert.deepEqual(shares({ ...rest, from: 'night', out: 1 }).map((p) => p.light), ['dusk']); assert.deepEqual(shares({ ...rest, from: 'night', out: 0 }).map((p) => p.light), ['night'], 'outside it may be another light than inside');
});
test('while anything changes the pictures add up to one, and none of them jumps', () => {
  let last = new Map<string, number>(); for (let i = 0; i <= 200; i++) { const t = i / 200, l: Look = { from: 'day', to: 'night', out: t, white: true, year: t * .99, dark: Math.max(0, t * 2 - 1) }, now = new Map(shares(l).map((p) => [`${p.light}${p.white}${p.out}`, p.share]));
    assert.ok(Math.abs(sum(l) - 1) < 1e-9); if (i) for (const k of new Set([...now.keys(), ...last.keys()])) assert.ok(Math.abs((now.get(k) ?? 0) - (last.get(k) ?? 0)) < .02, `${k} at ${t}`); last = now; }
  assert.ok(shares({ ...rest, from: 'day', to: 'day', dark: .5 }).every((p) => !p.out), 'by day no lamp is missing');
});
test('the gain for the dark comes with the dark', () => { assert.equal(gainAt(0), 0); assert.ok(Math.abs(gainAt(1) - 1.6) < 1e-9); for (let d = .1; d <= 1; d += .1) assert.ok(gainAt(d) > gainAt(d - .1)); });
