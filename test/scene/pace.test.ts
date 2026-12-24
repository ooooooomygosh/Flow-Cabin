import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace, type Pace } from '../../src/scene/pace.ts';

/** Feeds `sec` seconds of frames and returns the resolution afterwards. */
const run = (p: Pace, sec: number, ms: number | ((i: number) => number), want = 1000 / 60) => { let t = 0; for (let i = 0; t < sec * 1000; i++) { const d = typeof ms === 'number' ? ms : ms(i); t += d; p.frame(d, want); } return p.k; };

test('good frames change nothing', () => { const p = createPace(); assert.equal(run(p, 300, 16.7), 1); assert.equal(run(p, 300, 33.4, 1000 / 30), 1); });
test('a busy spell lowers the picture, and it comes back afterwards', () => {
  const p = createPace(); run(p, 5, 16.7); assert.ok(run(p, 15, 60) < .7); const low = p.k;
  run(p, 15, 16.7); assert.equal(p.k, low, 'not at once'); assert.equal(run(p, 100, 16.7), 1);
});
test('it notices slow frames at 30 a second too', () => { const p = createPace(); run(p, 3, 33.4, 1000 / 30); assert.ok(run(p, 12, 80, 1000 / 30) < 1); });
test('it never goes below the coarsest level', () => { const p = createPace(); assert.ok(Math.abs(run(p, 600, 90) - .82 ** 4) < 1e-9); });
test('a level that keeps failing is tried less and less often', () => {
  const p = createPace(); let ups = 0, was = p.k; // this machine manages .82, never 1
  for (let t = 0; t < 1800_000;) { const ms = p.k > .9 ? 40 : 16.7; t += ms; p.frame(ms, 16.7); if (p.k > was) ups++; was = p.k; }
  assert.ok(ups >= 3 && ups <= 6, `${ups} tries in half an hour`);
});
test('a single hitch neither lowers the picture nor starts the wait again', () => {
  const p = createPace(); run(p, 1, 16.7); while (p.k === 1) p.frame(60, 16.7);
  assert.equal(run(p, 24, (i) => (i % 200 === 199 ? 50 : 16.7)), 1);
});
test('sleeping, hiding and coming back are not slow frames', () => {
  const p = createPace(); for (let i = 0; i < 200; i++) { p.frame(30_000, 16.7); p.frame(40, 16.7); } assert.equal(p.k, 1);
  for (let i = 0; i < 50; i++) { p.rest(); for (let j = 0; j < 30; j++) p.frame(60, 16.7); } assert.equal(p.k, 1);
});
test('choosing a quality starts afresh', () => { const p = createPace(); run(p, 20, 60); assert.ok(p.k < 1); p.reset(); assert.equal(p.k, 1); });
