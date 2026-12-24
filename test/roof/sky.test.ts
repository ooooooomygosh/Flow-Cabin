import test from 'node:test';
import assert from 'node:assert/strict';
import { AREA, DAYS, TONIGHT, comes, dust, fieldOf, floorAt, placeOf, radius, seen, starsOf, toSky, tonight, type P } from '../../src/rooms/roof/sky.ts';
import { addDays, bounds, type Day } from '../../src/days/model.ts';
import { UNDER, area } from '../../src/scene/area.ts';

const TODAY = '2026-12-24', NOW = bounds(TODAY)[0] + 12 * 3600_000, WINDOWS = [[1080, 700, 0], [1440, 900, 0], [1440, 900, 1], [1920, 1080, 0], [2560, 1080, 0]] as const;
const day = (key: string, n: number, finished = true): Day => { const t = bounds(key)[0] + 5 * 3600_000; return { key, plays: [], focus: Array.from({ length: n }, (_, i) => ({ at: t + i * 1800_000, sec: 1500, note: `第 ${i}`, planned: 1500, finished })) }; };
const apart = (all: P[]) => Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));

test('a finished stretch is a star for five weeks, one that was broken off is none', () => {
  const days = [day(addDays(TODAY, -DAYS), 2), day(addDays(TODAY, 1 - DAYS), 1), day(addDays(TODAY, -3), 2, false), day(TODAY, 3)], s = starsOf(days, NOW);
  assert.deepEqual(s.map((x) => x.day), [addDays(TODAY, 1 - DAYS), TODAY, TODAY, TODAY]); assert.equal(s[1].note, '第 0'); assert.equal(new Set(s.map((x) => x.key)).size, 4);
});
test('a star keeps its place when others are added, also on a day with many', () => {
  const at = (n: number) => new Map(starsOf([day(TODAY, n)], NOW).map((s) => [s.key, s.n])), four = at(4), six = at(6); assert.equal(six.size, 4);
  for (const [k, n] of six) if (four.has(k)) assert.equal(four.get(k), n); assert.equal(new Set(six.values()).size, 4);
});
test('five full weeks: every star stands in the free sky of the window, below the words of the strip, and none on another', () => {
  for (const [w, h, s] of WINDOWS) {
    const f = fieldOf(w, h, s > 0), all = starsOf(Array.from({ length: DAYS }, (_, i) => day(addDays(TODAY, i + 1 - DAYS), 4)), NOW).map((x) => toSky(f, placeOf(x.n))); assert.equal(all.length, DAYS * 4);
    for (const [x, y] of all) assert.ok(x >= f.l && x <= f.r && y >= f.t && y <= floorAt(x) && x < AREA[0] && y < AREA[1]); assert.ok(apart(all) * f.k > 7, `${apart(all) * f.k} in ${w}x${h}`);
    const r = area(w, h, s > 0, 'roof'), k = Math.max(r.w / 1672, r.h / 941) * 1.012; assert.ok(r.y + (f.t - (941 - r.h / k) / 2) * k > UNDER + 4, `${w}x${h}`);
  }
});
test('the stars of one evening come one after another, the last one with the bell', () => {
  const out = (k: number) => Array.from({ length: TONIGHT }, (_, i) => comes(i, k)); assert.ok(out(0).every((v) => v === 0)); assert.ok(out(1).every((v) => v === 1)); assert.equal(out(.5).filter((v) => v === 1).length, TONIGHT / 2);
  for (let k = 0; k < 1; k += .01) assert.ok(out(k).filter((v) => v > 0 && v < 1).length <= 1);
});
test('they leave the ones alone that stay', () => {
  for (const [w, h, s] of WINDOWS) { const f = fieldOf(w, h, s > 0), kept = starsOf([day(TODAY, 4), day(addDays(TODAY, -1), 4)], NOW).map((x) => toSky(f, placeOf(x.n))), t = tonight(f, kept); assert.equal(t.length, TONIGHT); for (const p of t) assert.ok(kept.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= 30)); assert.deepEqual(tonight(f, kept), t); }
});
test('the evening brings the bright ones first, longer work a larger star', () => {
  assert.ok(seen(.9, .5) > .3); assert.equal(seen(.1, .5), 0); assert.equal(seen(.1, 1), 1); assert.equal(seen(1, 0), 0); assert.ok(radius(300) < radius(1500) && radius(1500) < radius(5400) && radius(36_000) <= 4.7);
});
test('the dust lies in the sky and stays where it is', () => { const d = dust(170); assert.deepEqual(d, dust(170)); for (const s of d) assert.ok(s.x >= 0 && s.x < AREA[0] && s.r > 0 && s.a < .75); });
