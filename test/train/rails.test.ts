import test from 'node:test';
import assert from 'node:assert/strict';
import { journey, speedAt, stopAt, whereAt } from '../../src/rooms/train/journey.ts';
import { LINES } from '../../src/rooms/train/lines.ts';
import { PX, REST, SIGN, burning, drive, edge, inView, tail, type Berth, type Sign } from '../../src/rooms/train/rails.ts';

const line = LINES[0], sign = (i: number): Sign => ({ line: line.id, name: line.stops[i] }), HOME = sign(0), FPS = 60;
/** The stage's own way of answering a wish. */
function world(way = 100, pace = 0) { let berths: Berth[] = [], clock = 0; const w = { way, pace, get berths() { return berths; }, get clock() { return clock; }, step(n: Omit<Parameters<typeof drive>[1], 'way' | 'pace' | 'clock'>) { const r = drive(berths, { ...n, way: w.way, pace: w.pace, clock }); berths = r.berths; const dt = 1 / FPS; w.pace += (r.wish - w.pace) * Math.min(1, dt * .45); w.way += w.pace * dt; clock += 1000 * dt; return r.wish; } }; return w; }
const still = { coming: null, plan: () => 0, jump: false };

test('whoever comes in finds the train standing at the cabin, the lamp burning', () => {
  const w = world(); w.step({ ...still, stand: HOME, jump: true }); for (let i = 0; i < 600; i++) w.step({ ...still, stand: HOME }); assert.equal(w.berths.length, 1); assert.ok(Math.abs(edge(w.berths[0], w.way) - (REST - SIGN)) < 1); assert.equal(burning(w.berths[0], w.clock), 1); assert.equal(w.way, 100);
});
test('a whole ride: the cabin slides away, stations pass with their names, and the train stands at the last one just as the time is up', () => {
  const j = journey(line, 25 * 60), w = world(); w.step({ ...still, stand: HOME, jump: true }); const seen: string[] = []; let prev = new Map(w.berths.map((b) => [b.name, edge(b, w.way)])), sec = 0;
  for (let i = 0; i < 25 * 60 * FPS; i++) {
    sec = i / FPS; const at = whereAt(j, sec), next = stopAt(j, at.n + 1); w.step({ stand: null, coming: { sign: sign(next.i), sec: next.at - sec, last: at.n + 1 === j.to }, plan: (t) => speedAt(j, sec + t), jump: false }); assert.ok(w.pace >= -.001);
    const now = new Map(w.berths.map((b) => [b.name, edge(b, w.way)])); for (const [n, x] of now) { const p = prev.get(n); if (p == null) assert.ok(x > 1188, `${n} appears out of sight, not at ${x}`); else assert.ok(p - x >= -.01 && p - x < PX / FPS * 1.05, `${n} jumps`); if (inView({ at: w.berths.find((b) => b.name === n)!.at }, w.way) && seen.at(-1) !== n) seen.push(n); } prev = now;
  }
  assert.deepEqual(seen, line.stops.slice(0, j.to + 1)); const last = w.berths.at(-1)!; assert.ok(Math.abs(edge(last, w.way) - (REST - SIGN)) < 12, `stands at ${edge(last, w.way)}`); assert.ok(w.pace < .04, `still rolls ${w.pace}`); assert.equal(burning(last, w.clock), 0);
  const up = w.clock; for (let i = 0; i < 240; i++) w.step({ ...still, stand: sign(j.to) }); assert.equal(w.berths.length, 1); assert.ok(Math.abs(edge(w.berths[0], w.way) - (REST - SIGN)) < 4); assert.ok(w.berths[0].since! - up < 700, `the lamp ${w.berths[0].since! - up} ms after the time`); assert.equal(burning(w.berths[0], w.clock), 1);
});
test('getting off anywhere brings the platform of that station, from out of sight, and the train comes to rest at it', () => {
  for (const pace of [0, .4, 1]) { const w = world(50, pace); let first = true, t = 0; for (let i = 0; i < 40 * FPS; i++) { w.step({ ...still, stand: sign(2) }); if (first) { assert.ok(edge(w.berths[0], w.way) >= 1188); first = false; } if (!t && w.berths[0].since != null) t = i / FPS; } assert.ok(t > 3 && t < 20, `${t} s`); assert.ok(Math.abs(edge(w.berths[0], w.way) - (REST - SIGN)) < 1.5); }
});
test('back to the cabin: the old platform has left before the new one is there', () => {
  const w = world(); w.step({ ...still, stand: sign(3), jump: true }); let both = 0; for (let i = 0; i < 40 * FPS; i++) { w.step({ ...still, stand: HOME }); if (w.berths.length === 2) { both++; assert.ok(Math.abs(w.berths[1].at - w.berths[0].at) * PX >= 1500); } } assert.ok(both > 60); assert.equal(w.berths.length, 1); assert.equal(w.berths[0].name, HOME.name); assert.ok(w.berths[0].since != null);
});
test('a pause on the way in stops the platform with the land; it does not jump when the ride goes on', () => {
  const j = journey(line, 25 * 60), w = world(10, 1); let sec = 25 * 60 - 40, x: number | null = null, held = 0; const run = (n: number, paused: boolean) => { for (let i = 0; i < n * FPS; i++) { const at = whereAt(j, sec); if (at.there) w.step({ ...still, stand: sign(j.to) }); else { const next = stopAt(j, at.n + 1); w.step({ stand: null, coming: paused ? null : { sign: sign(next.i), sec: next.at - sec, last: true }, plan: (t) => (paused ? 0 : speedAt(j, sec + t)), jump: false }); } const b = w.berths.find((q) => q.name === line.stops[j.to]); if (b) { const y = edge(b, w.way); if (x != null) assert.ok(Math.abs(y - x) < PX / FPS * 1.05); x = y; } if (!paused) sec += 1 / FPS; else held++; } };
  run(30, false); assert.ok(x != null, 'it is in sight'); run(8, true); run(30, false); assert.ok(held > 0); assert.ok(Math.abs(x! - (REST - SIGN)) < 3, `${x}`); assert.ok(Math.abs(tail(w.pace)) < .02);
});
