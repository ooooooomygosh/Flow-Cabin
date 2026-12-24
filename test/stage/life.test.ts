import assert from 'node:assert/strict';
import test from 'node:test';
import { createLife, type Mood } from '../../src/stage/life.ts';

const calm: Mood = { writing: false, playing: false, beat: 0, energy: 0, look: [0, 0], attentive: false, sleepy: false };
/** What is on her eyes, frame by frame: open, half, shut. */
function eyes(seconds: number, m: Mood = calm, hold?: (t: number) => boolean) {
  let seed = 7; const life = createLife(() => (seed = seed * 16807 % 2147483647) / 2147483647), out: string[] = [];
  for (let i = 0; i < seconds * 60; i++) { if (hold) life.hold(hold(i / 60)); const p = life.step(1 / 60, m); assert.ok([0, 1].includes(p.half) && [0, 1].includes(p.full) && p.half + p.full < 2, 'one drawing at a time'); out.push(p.full ? 's' : p.half ? 'h' : 'o'); }
  return out.join('');
}

test('a blink is whole drawings one after the other: half, shut, half', () => {
  const blinks = eyes(120).split(/o+/).filter(Boolean); assert.ok(blinks.length > 14, `${blinks.length} in two minutes`);
  for (const b of blinks) assert.match(b, /^h{2,4}s{4,6}h{3,5}$/);
});
test('late at night it takes its time', () => { const b = eyes(60, { ...calm, sleepy: true }).split(/o+/).filter(Boolean); assert.ok(b.every((x) => /^h+s+h+$/.test(x) && x.length > 24 && x.length < 30)); });
test('eyes that are held close by way of the half drawing and come back the same way', () => { const s = eyes(6, calm, (t) => t > 1 && t < 4); assert.match(s.slice(60, 100), /^[os h]*hs+$/); assert.ok(/^s+$/.test(s.slice(110, 238))); assert.match(s.slice(238, 262), /^s+h+o+$/); });
