import test from 'node:test';
import assert from 'node:assert/strict';
import { Cord, N, marks, own, sky } from '../../src/app/dock/thread/cord.ts';
import { HALF, SHUT, SIT, SLACK, STAND, STROLL, WALK, Walker } from '../../src/app/dock/thread/walk.ts';

const STUFF = { thread: { pace: 3, rest: 5.5, bed: 120, round: .04 }, rail: { pace: 3.4, rest: 9, bed: 1500, round: 1 } };
test('the line follows the finger, and when it is let go it comes to rest by itself', () => {
  for (const stuff of Object.values(STUFF)) { const c = new Cord(); c.stuff = stuff; for (let i = 0; i < 40; i++) c.step(1 / 60, { at: .4, to: -9 }); const m = Math.round(.4 * N); assert.ok(Math.abs(c.y[m] + 9) < .5, `${c.y[m]}`); assert.equal(c.y[0], 0); assert.equal(c.y[N], 0);
    let n = 0; while (!c.still && n < 600) { c.step(1 / 60, null); n++; for (const y of c.y) assert.ok(Math.abs(y) < 12, 'it never flies away'); } assert.ok(n < 240, `${n} pictures`); assert.equal(c.at(.4), 0); }
});
test('it stands a slow machine', () => { const c = new Cord(); for (const dt of [1 / 60, .2, 1.5, 0, .05]) for (let i = 0; i < 30; i++) c.step(dt, { at: i / 30, to: i % 2 ? 7 : -9 }); for (const y of c.y) assert.ok(Number.isFinite(y) && Math.abs(y) < 14); });
test('signals stand at easy seconds, a few of them', () => { assert.deepEqual(marks(0), []); assert.deepEqual(marks(210), [30, 60, 90, 120, 150, 180]); assert.deepEqual(marks(24), [5, 10, 15, 20]); for (let s = 21; s < 9000; s += 13) { const m = marks(s); assert.ok(m.length >= 1 && m.length <= 7, `${s}: ${m.length}`); assert.ok(m.at(-1)! < s); } });
test('a song has its own sky, always the same', () => {
  const all = new Set<string>(); for (let i = 0; i < 300; i++) { const s = sky(`song/${i}`); all.add(JSON.stringify(s)); assert.deepEqual(s, sky(`song/${i}`)); assert.ok(s.length >= 6 && s.length <= 8); assert.equal(s[0].u, 0); assert.equal(s.at(-1)!.u, 1); assert.equal(s[0].y, 0); assert.equal(s.at(-1)!.y, 0);
    for (let k = 1; k < s.length; k++) { assert.ok(s[k].u - s[k - 1].u > .05, 'they never crowd'); assert.ok(Math.abs(s[k].y) <= 1); } for (let k = 1; k < s.length - 1; k++) assert.ok(Math.abs(s[k].y - s[k - 1].y) >= .44, 'never a row'); }
  assert.equal(all.size, 300); const o = own('a'); assert.equal(o(3), own('a')(3)); assert.notEqual(o(3), own('b')(3));
});

/** Numbers that are always the same, so that the cat does the same each time. */
const dice = (seed: number) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
test('the cat never strays far from the song, and most of the time it stands', () => {
  for (const seed of [1, 7, 99]) for (const pace of [.4, .7, 2.2]) { const w = new Walker(dice(seed)); let p = 30, still = 0, steps = 0, last = -1; for (let i = 0; i < 60 * 120; i++) { p += pace / 60; w.step(1 / 60, p, true, false); assert.ok(Math.abs(w.x - p) < SLACK * 4.1, `${w.x} ${p}`); assert.ok(w.pose >= 0 && w.pose < SIT || w.pose === HALF); if (!w.walking) still++; else if (w.pose !== last) steps++; last = w.pose; } assert.ok(still / 7200 > .7 - pace / STROLL, `${still}`); assert.ok(steps > 14); }
});
test('it sits down when the music rests, flicks its tail now and then, and gets up again', () => {
  const w = new Walker(dice(5)); for (let i = 0; i < 300; i++) w.step(1 / 60, 40, true, false); for (let i = 0; i < 90; i++) w.step(1 / 60, 40, false, false); assert.equal(w.pose, SIT); const x = w.x, seen = new Set<number>(); let pictures = 0;
  for (let t = 0; t < 120;) { const dt = Math.max(.04, w.next), was: number = w.pose; w.step(dt, 40, false, false); t += dt; seen.add(w.pose); if (w.pose !== was) pictures++; assert.ok(w.pose >= SIT && w.pose <= SHUT); } assert.equal(w.x, x); assert.ok(seen.has(SIT + 4), 'its tail'); assert.ok(pictures < 160, `${pictures} pictures in two minutes`);
  for (let i = 0; i < 60; i++) w.step(1 / 60, 40, true, false); assert.equal(w.pose, STAND);
});
test('when the line grows shorter the cat goes along and never stands beside it', () => {
  const w = new Walker(dice(4)), at = (share: number, L: number) => 22 + (L - 25) * share; for (const share of [.1, .45, .8, 1]) for (const far of [-3, 0, 3]) { w.reset(); w.step(0, at(share, 519), true, false); w.x += far; let L = 519; for (let i = 0; i < 30; i++) { const next = 144 + 375 * Math.max(0, 1 - (i + 1) / 22), was = at(share, L), p = at(share, next); w.carry(was, p, (next - 25) / (L - 25)); L = next; w.step(1 / 60, p, true, false); assert.ok(Math.abs(w.x - p) <= SLACK + .3, `${share} ${i}: ${w.x} ${p}`); assert.equal(w.way, 1); } }
  w.reset(); w.step(0, 30, true, false); w.x = 400; w.carry(300, 90, .25); assert.equal(w.x, 115, 'also if it was on its way to a place'); w.carry(90, 300, 4); assert.equal(w.x, 325, 'and longer: it keeps its distance');
});
test('it runs after a place that was chosen, and back it runs the other way round', () => {
  const w = new Walker(dice(3)); w.step(0, 20, true, false); for (let i = 0; i < 60 && Math.abs(w.x - 150) > SLACK * 4; i++) { w.step(1 / 60, 150, true, false); assert.ok(w.pose >= WALK && w.pose < STAND); assert.equal(w.way, 1); } assert.ok(Math.abs(w.x - 150) <= SLACK * 4); w.step(1 / 60, 40, true, false); assert.equal(w.way, -1); for (let i = 0; i < 90; i++) w.step(1 / 60, 40, true, false); assert.ok(Math.abs(w.x - 40) <= SLACK * 4); assert.equal(w.way, 1);
});
test('a place chosen while the music rests: it goes there and sits down at once', () => {
  const w = new Walker(dice(11)); w.step(0, 20, false, false); assert.equal(w.pose, SIT); let t = 0; for (; t < 6 && !(w.pose === SIT && w.x > 90); ) { const dt = Math.min(1.5, Math.max(.02, w.next)); w.step(dt, 100, false, false); t += dt; } assert.ok(Math.abs(w.x - 100) < 1, `${w.x}`); assert.ok(t < 3.5, `${t} s`);
});
