import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME, LINES, TRIPS, lineOf, lineOn } from '../../src/rooms/train/lines.ts';
import { PAWS, cutAbove, journey, keepsFor, lookAt, minutesTo, named, passing, speedAt, stopAt, whereAt } from '../../src/rooms/train/journey.ts';
import { IDLE, MIN, begin, pause, read, resume } from '../../src/focus/machine.ts';

test('every line leaves from the cabin and keeps its minutes', () => {
  for (const l of LINES) {
    assert.equal(l.stops.length, 12, l.name); assert.equal(l.stops[0], HOME); assert.equal(l.at.length, 12); assert.equal(new Set(l.stops).size, 12, `${l.name} has a station twice`);
    for (const [min, i] of TRIPS) assert.equal(l.at[i], min, `${l.name} ${min}`);
    for (let i = 1; i < 12; i++) { const g = l.at[i] - l.at[i - 1]; assert.ok(Number.isInteger(g) && g >= 6 && g <= 11, `${l.name} ${l.stops[i]} ${g}`); }
    for (let i = 1; i < 12; i++) assert.ok(!([...l.stops[i]].length > 2 && [...l.stops[i - 1]].length > 2), `${l.name}: two long names side by side`);
  }
  assert.equal(new Set(LINES.map((l) => l.id)).size, LINES.length); assert.equal(lineOf('gone').id, LINES[0].id);
});
test('another line every day, the same one all day long', () => {
  const day = (n: number, h = 12) => new Date(2026, 11, 23 + n, h);
  for (let i = 0; i < 40; i++) assert.notEqual(lineOn(day(i)).id, lineOn(day(i + 1)).id);
  for (const h of [4, 23, 24, 27]) assert.equal(lineOn(day(0, h)).id, lineOn(day(0)).id, `${h} o'clock`); for (const t of [-8.6e15, 8.6e15, 9e15, NaN]) assert.ok(lineOn(t), 'a line runs on every day, also on one no calendar has'); assert.notEqual(lineOn(day(0, 3)).id, lineOn(day(0)).id, 'before four it is still the night before'); assert.equal(new Set(Array.from({ length: LINES.length }, (_, i) => lineOn(day(i)).id)).size, LINES.length);
});
test('the length decides the destination and the train is there to the second', () => {
  const l = LINES[0];
  for (const [min, i] of TRIPS) { const j = journey(l, min * 60); assert.equal(j.to, i); assert.equal(stopAt(j, i).at, min * 60); }
  for (const min of [5, 15, 30, 45, 60, 120, 240]) { const j = journey(l, min * 60); assert.ok(Math.abs(stopAt(j, j.to).at - min * 60) < 1e-6, String(min)); assert.ok(whereAt(j, min * 60).there); }
  assert.equal(journey(l, 5 * 60).to, 1); assert.equal(journey(l, 240 * 60).to, 11);
});
test('along the way: last station, next one and the minutes', () => {
  const l = LINES[0], j = journey(l, 50 * 60); let w = whereAt(j, 0); assert.equal(w.from.name, HOME); assert.equal(w.next.name, l.stops[1]); assert.equal(minutesTo(w), l.at[1]); assert.equal(w.k, 0);
  w = whereAt(j, l.at[2] * 60); assert.equal(w.from.name, l.stops[2]); assert.equal(w.n, 2);
  w = whereAt(j, l.at[2] * 60 - 30); assert.equal(w.next.name, l.stops[2]); assert.equal(minutesTo(w), 1);
  w = whereAt(j, 50 * 60 - 1); assert.equal(w.next.name, '湖心'); assert.equal(w.there, false);
  w = whereAt(j, 50 * 60 + 20); assert.equal(w.there, true); assert.equal(w.from.name, '湖心'); assert.equal(minutesTo(w), 0);
});
test('a pause stands on the open track', () => {
  const T = 1_800_000_000_000; let r = begin(IDLE, T, { minutes: 50, note: '' }).run; const j = journey(LINES[0], r.length), at = (t: number) => whereAt(j, read(r, t).elapsed);
  r = pause(r, T + 12 * MIN).run; const a = at(T + 12 * MIN), b = at(T + 40 * MIN); assert.deepEqual(a, b);
  r = resume(r, T + 40 * MIN).run; assert.deepEqual(at(T + 40 * MIN), a); assert.deepEqual(at(T + 45 * MIN), whereAt(j, 17 * 60)); assert.equal(at(T + 77 * MIN).there, false); assert.equal(at(T + 78 * MIN).there, true);
});
test('staying on goes past the destination and turns round at the end of the line', () => {
  const l = LINES[0], j = journey(l, 50 * 60); let w = whereAt(j, 50 * 60 + 30, true); assert.equal(w.there, false); assert.equal(w.from.name, '湖心'); assert.equal(w.next.name, l.stops[7]);
  const all = journey(l, 90 * 60); w = whereAt(all, 90 * 60 + 5, true); assert.equal(w.next.name, l.stops[10]); assert.equal(w.next.at, (90 + l.at[11] - l.at[10]) * 60);
  assert.equal(whereAt(all, 180 * 60, true).from.name, HOME);
});
test('without an end the train just goes on', () => {
  const j = journey(LINES[2], null); assert.equal(j.to, 0); assert.equal(whereAt(j, 0).next.name, LINES[2].stops[1]); assert.equal(whereAt(j, 25 * 60).from.name, LINES[2].stops[3]); assert.ok(whereAt(j, 5 * 3600).next.at > 5 * 3600);
});
test('speed: gathers way, slows for a station, stands at the last one', () => {
  const j = journey(LINES[0], 25 * 60), s = (t: number) => speedAt(j, t), first = LINES[0].at[1] * 60;
  assert.ok(s(0) < .2 && s(0) > 0); assert.equal(s(120), 1); assert.ok(s(first) < .5 && s(first) > .3); assert.equal(s(first + 40), 1); assert.ok(s(25 * 60 - 6) < .5); assert.equal(s(25 * 60), 0); assert.equal(s(25 * 60 + 60), 0); assert.ok(speedAt(j, 25 * 60 + 90, true) > .5);
  for (let t = 0; t < 1600; t++) assert.ok(s(t) >= 0 && s(t) <= 1);
  assert.equal(passing(whereAt(j, first + 3), first + 3), LINES[0].stops[1]); assert.equal(passing(whereAt(j, first + 60), first + 60), null); assert.equal(passing(whereAt(j, 3), 3), null);
});
test('names stand where there is room, the one that matters first', () => {
  const all = named(12, 70, 5, () => 54); assert.ok(all.every(Boolean)); const few = named(12, 32, 5, () => 40); assert.ok(few[0] && few[5] && few[11] && !few[4] && !few[6]);
  for (let i = 0, last = -9; i < 12; i++) if (few[i]) { assert.ok((i - last) * 32 >= 47); last = i; }
});
test('getting off keeps the last station', () => {
  const l = LINES[0], j = journey(l, 50 * 60); assert.equal(keepsFor(whereAt(j, 60), 60), null); const sec = l.at[2] * 60 + 40; assert.deepEqual(keepsFor(whereAt(j, sec), sec), { to: l.stops[2], min: l.at[2] + 1 });
});
test('a flat window loses the foot first, then the head, without a step', () => { assert.equal(cutAbove(0), 0); assert.equal(cutAbove(PAWS), 0); assert.equal(cutAbove(PAWS + 60), 60); });
test('the picture is hung by what strip and bar leave free of it', () => {
  const rowAt = (y: number, r: { y: number; h: number }, k: number, f: number) => (y - (r.y + r.h / 2 - f * 941 * k)) / k;
  for (const [r, top, low, k] of [[{ y: 0, h: 1080 }, 46, 1004, 1.162], [{ y: 45, h: 810 }, 46, 824, .8716], [{ y: 46, h: 608 }, 46, 624, .6537]] as const) {
    const f = lookAt(r, top, low, 941, k), head = rowAt(top, r, k, f), foot = 941 - rowAt(low, r, k, f);
    assert.ok(Math.abs(foot - PAWS) < .01, `the bar takes ${foot} rows, not the paws`); assert.ok(Math.abs(head - (941 - PAWS - (low - top) / k)) < .01);
  }
  const f = lookAt({ y: 60, h: 941 }, 60, 1001, 941, 1); assert.equal(f, .5); // all of it fits: the middle
});
