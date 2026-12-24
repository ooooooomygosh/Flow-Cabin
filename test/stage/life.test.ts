import assert from 'node:assert/strict';
import test from 'node:test';
import { createLife, type Mood } from '../../src/stage/life.ts';
import { ALIVE, STROKE, stroked } from '../../src/stage/alive.ts';

const calm: Mood = { writing: false, sleepy: false };
/** What is on her eyes, frame by frame: open, half, shut. */
function eyes(seconds: number, m: Mood = calm) {
  let seed = 7; const life = createLife(() => (seed = seed * 16807 % 2147483647) / 2147483647), out: string[] = [];
  for (let i = 0; i < seconds * 60; i++) { const p = life.step(1 / 60, m); assert.ok([0, 1].includes(p.half) && [0, 1].includes(p.full) && p.half + p.full < 2, 'one drawing at a time'); out.push(p.full ? 's' : p.half ? 'h' : 'o'); }
  return out.join('');
}

test('a blink is whole drawings one after the other: half, shut, half', () => {
  const blinks = eyes(120).split(/o+/).filter(Boolean); assert.ok(blinks.length > 14, `${blinks.length} in two minutes`);
  for (const b of blinks) assert.match(b, /^h{2,4}s{4,6}h{3,5}$/);
});
test('late at night it takes its time', () => { const b = eyes(60, { ...calm, sleepy: true }).split(/o+/).filter(Boolean); assert.ok(b.every((x) => /^h+s+h+$/.test(x) && x.length > 24 && x.length < 30)); });
test('two blinks may follow each other, never three', () => {
  for (const m of [calm, { ...calm, writing: true }]) { const s = eyes(900, m); let run = 0, pairs = 0; for (const gap of s.split(/[hs]+/)) { run = gap.length > 0 && gap.length < 20 ? run + 1 : 0; pairs = Math.max(pairs, run); assert.ok(run < 2, 'three in a row'); } assert.equal(pairs, 1); }
});
test('a cat that is touched answers at once, in every room it is in, and comes to rest again', () => {
  assert.ok(Math.abs(stroked(.09).ears[0]) > .5, 'within a tenth of a second'); assert.ok(stroked(.5).head > .95); for (const t of [-1, 0, STROKE, 9]) { const s = stroked(t); assert.ok(Math.abs(s.ears[0]) + Math.abs(s.ears[1]) + s.head < 1e-6, `${t}`); }
  for (const id of ['desk', 'brew', 'train', 'roof', 'days', 'plan', 'rest'] as const) { const c = ALIVE[id].cat; assert.ok(c && c.ears.length && c.head[2] > 0, id); }
});
