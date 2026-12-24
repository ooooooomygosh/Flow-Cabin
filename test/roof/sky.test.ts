import test from 'node:test';
import assert from 'node:assert/strict';
import { cameRound, APART, TITLE, amount, bright, canRead, clear, constellation, cross, darkness, fieldOf, figure, floorAt, fromSky, look, places, radius, restOf, reviveKept, seen, short, slipIn, speck, toSky, told, warmth, wishesIn, yearName, yearOn, type P, type Wish } from '../../src/rooms/roof/sky.ts';
import { addMonths, bounds, daysIn, type Day } from '../../src/days/model.ts';
import { hexToLch } from '../../src/lib/tint.ts';
import { area } from '../../src/scene/area.ts';
import type { Track } from '../../src/shared/types.ts';

const MONTHS = Array.from({ length: 24 }, (_, i) => addMonths('2025-06', i)), WINDOWS: [number, number, number][] = [[1440, 900, 0], [1080, 700, 0], [1920, 1080, 0], [2560, 1080, 0], [1440, 900, 372], [1080, 700, 372], [1280, 800, 0]];
const track = (title: string, artist: string, album?: string): Track => ({ id: `${album ?? title}/${title}`, source: 'local', title, artists: artist ? [artist] : [], album, albumId: album });
const day = (key: string, plays: [Track, number][], focus = 0, tint = '#7b2d2b'): Day => { const t = bounds(key)[0]; return { key, plays: plays.map(([x, sec], i) => ({ at: t + i * 1e6, sec, track: x, tint })), focus: focus ? [{ at: t, sec: focus, note: '', planned: null, finished: true }] : [] }; };

test('a month always looks the same, and every day has its place', () => {
  for (const m of MONTHS.slice(0, 4)) { const a = figure(m); assert.equal(a.length, daysIn(m).length); assert.deepEqual(places(m, fieldOf(1440, 900)), places(m, fieldOf(1440, 900))); }
  assert.notDeepEqual(figure('2025-06'), figure('2026-06'));
  let n = 0; while (look('2031-03', 10)) { n++; if (n === 5) figure('2031-04'); } assert.ok(n > 5 && n < 60); assert.equal(figure('2031-03').length, 31, 'looked for a little at a time, with another month in between'); assert.equal(look('2031-03', 10), false);
});
test('stars keep apart, stay in the free sky and off the writing, in every window', () => {
  for (const [w, h, s] of WINDOWS) { const f = fieldOf(w, h, s > 0); for (const m of MONTHS) { const p = places(m, f);
    for (const [i, a] of p.entries()) {
      assert.ok(a[0] >= f.l - .5 && a[0] <= f.r + .5 && a[1] >= f.t - .5 && a[1] <= floorAt(a[0]) + .5, `${m} ${i} at ${a} in ${w}x${h}`);
      assert.ok(a[0] >= f.l + TITLE[0] || a[1] >= f.t + TITLE[1], `${m} ${i} lies on the name`);
      const q = restOf(f); assert.ok(q.over || a[0] <= q.l || a[1] >= q.b, `${m} ${i} at ${a} lies under the slip in ${w}x${h}`);
      for (let j = i + 1; j < p.length; j++) assert.ok(Math.hypot(a[0] - p[j][0], a[1] - p[j][1]) > APART * .8, `${m} ${i} ${j} too close in ${w}x${h}`);
    } } }
});
test('in the usual window the river does not cross itself', () => {
  let n = 0; for (const m of MONTHS) { const p = places(m, fieldOf(1440, 900)); for (let i = 1; i < p.length; i++) for (let j = i + 2; j < p.length; j++) if (cross(p[i - 1], p[i], p[j - 1], p[j])) n++; } assert.ok(n <= 2, `${n} crossings in two years`);
});
test('every star stands in the window, below the strip', () => {
  for (const [w, h] of [[1440, 900], [1080, 700], [1920, 1080]]) { const f = fieldOf(w, h), r = area(w, h, false, 'roof'), k = Math.max(r.w / 1672, r.h / 941) * 1.012, left = (1672 - w / k) / 2; assert.ok(f.l > left + 20); assert.ok(r.y + (f.t - (941 - r.h / k) / 2) * k > 46 + 20); }
});
test('a small window shows nearly the same river', () => { // it is not squeezed into knots
  let n = 0; for (const m of MONTHS) for (const [w, h] of [[1080, 700], [1280, 800], [1920, 1080]]) { const p = places(m, fieldOf(w, h)); for (let i = 1; i < p.length; i++) for (let j = i + 2; j < p.length; j++) if (cross(p[i - 1], p[i], p[j - 1], p[j])) n++; } assert.ok(n <= 24, `${n} crossings in 72 skies`);
});
test('places come back from the sky they were given to', () => { const f = fieldOf(1440, 900), p: P = [700, 180], q = toSky(f, fromSky(f, p)); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6); });
test('a wish finds a clear place near the one it was given', () => {
  const f = fieldOf(1440, 900), taken = places('2026-12', f); for (const want of [taken[4], taken[20], [900, 100], [f.l + 20, f.t + 20]] as P[]) { const p = clear(want, taken, f, 34); assert.ok(taken.every((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) >= 34)); assert.ok(p[0] >= f.l && p[0] <= f.r && p[1] >= f.t); assert.ok(p[0] > f.l + TITLE[0] || p[1] > f.t + TITLE[1]); }
});

test('more music and work make a brighter star', () => {
  const t = track('a', 'b', 'c'), b = [0, 60, 1800, 7200, 20_000].map((s) => bright(day('2026-12-01', s ? [[t, s]] : []))); assert.equal(b[0], 0); for (let i = 1; i < b.length; i++) assert.ok(b[i] >= b[i - 1] && b[i] <= 1); assert.ok(b[4] > .9 && b[1] >= .1);
  assert.ok(bright(day('2026-12-01', [], 3600)) > .3);
});
test('no star is green, blue or dark', () => {
  for (let i = 0; i < 4000; i++) { const hex = '#' + ((i * 2654435761) >>> 8 & 0xffffff).toString(16).padStart(6, '0'), [L, C, h] = hexToLch(warmth(hex)); assert.ok(L > .84, `${hex} ${L}`); assert.ok(C < .11); assert.ok(C < .012 || h < 100 || h > 350, `${hex} → ${h}`); }
  assert.match(warmth('nonsense'), /^#[0-9a-f]{6}$/); assert.notEqual(warmth('#d3a15a'), warmth('#d47a92'));
});
test('the evening brings the bright ones first', () => {
  assert.equal(darkness(12), 0); assert.equal(darkness(22), 1); assert.equal(darkness(3), 1); assert.ok(darkness(17) < darkness(18.5)); assert.ok(darkness(6.5) > darkness(7.2));
  assert.ok(seen(.9, .5) > .3); assert.equal(seen(.1, .5), 0); assert.equal(seen(.1, 1), 1); assert.equal(seen(1, 0), 0);
});
test('dust lies in the sky and stays where it is', () => { for (const m of MONTHS) for (const k of daysIn(m)) { const s = speck(k, .5); assert.deepEqual(s, speck(k, .5)); assert.ok(s.x >= 0 && s.x < 1 && s.y > -80 && s.y < 540 && s.r > 0 && s.a <= 1); } });

test('a month is named after its record, or after whoever filled it', () => {
  const a = track('开灯', '林间放映室', '晚风穿过旧书店'), b = track('回声', '林间放映室', '冬眠指南'), c = track('末班车', '末班', '雨夜电车');
  assert.equal(constellation([day('2026-12-01', [[a, 4000], [c, 1000]])]), '晚风穿过旧书店');
  assert.equal(constellation([day('2026-12-01', [[a, 4000], [b, 3500], [c, 3000]])]), '林间放映室');
  assert.equal(constellation([day('2026-12-01', [], 7200)]), '书桌'); assert.equal(constellation([day('2026-12-01', [[a, 30]])]), ''); assert.equal(constellation([]), '');
  assert.equal(constellation([day('2026-12-01', [[track('无名', ''), 4000]])]), '无名');
});
test('long titles become short names', () => {
  assert.equal(short('夜航星 (Deluxe Edition)'), '夜航星'); assert.equal(short('冬天的歌 - EP'), '冬天的歌'); assert.equal(short('Paper Moon Motel'), 'Paper Moon Motel'); assert.equal(short('二十四节气：写给每一个不想出门的日子的歌'), '二十四节气');
  assert.equal(short('（无题）'), '（无题）'); const s = short('Everything Everyone Ever Wanted To Hear About Winter'); assert.ok([...s].length < 26 && s.endsWith('…')); assert.ok(!/\s…/.test(s)); assert.equal([...short('一二三四五六七八九十一二三四五六七八九十')].length, 13);
});
test('the line of a month', () => { assert.equal(told(31 * 3600, 14 * 3600), '听了 31 小时 · 专注 14 小时'); assert.equal(told(0, 1500), '专注 25 分钟'); assert.equal(told(10, 0), ''); assert.equal(yearName('2025-12', '2026-12-23'), '二〇二五年'); assert.equal(yearName('2026-01', '2026-12-23'), ''); });

test('a wish shows its words on its day and from a year later on', () => {
  const w: Wish = { id: 1, day: '2026-12-23', text: '看一次极光', at: [.5, .5] }; assert.ok(canRead(w, '2026-12-23')); assert.ok(!canRead(w, '2026-12-24')); assert.ok(!canRead(w, '2027-12-22')); assert.ok(canRead(w, '2027-12-23')); assert.ok(canRead(w, '2028-02-01'));
  assert.equal(yearOn('2028-02-29'), '2029-03-01'); assert.deepEqual(['2026-11', '2026-12', '2027-01', '2027-12'].map((m) => wishesIn([w], m).length), [0, 1, 0, 1]);
});
test('a year later to the day it comes round, once', () => {
  const w: Wish = { id: 1, day: '2026-12-23', text: '看一次极光', at: [.5, .5] }, leap: Wish = { ...w, id: 2, day: '2028-02-29' }; assert.deepEqual(['2026-12-23', '2027-12-22', '2027-12-23', '2027-12-24', '2028-12-23', '2029-03-01'].map((d) => cameRound([w, leap], d)?.id), [undefined, undefined, 1, undefined, undefined, 2]);
});
test('damaged wishes cost nothing but themselves', () => {
  const good = { id: 5, day: '2026-12-23', text: '早点睡', at: [.2, .4] }; assert.deepEqual(reviveKept(null), { list: [], owed: 0, waited: undefined }); assert.deepEqual(reviveKept('x').list, []); assert.deepEqual(reviveKept({ list: 5 }).list, []);
  const k = reviveKept({ list: [good, null, 3, { id: 'a' }, { ...good }, { id: 6, day: 'soon', text: 'x' }, { id: 7, day: '2026-01-02', text: '  ' }, { id: 8, day: '2026-01-02', text: '好', at: ['x'] }], owed: 99, waited: null });
  assert.deepEqual(k.list.map((w) => w.id), [5, 8]); assert.deepEqual(k.list[1].at, [.5, .3]); assert.equal(k.owed, 3); assert.equal(k.waited, null); assert.equal(reviveKept({ waited: 44 }).waited, undefined); assert.equal(reviveKept({ waited: 11 }).waited, 11); assert.equal(reviveKept({}).waited, undefined);
});

test('a slip rests in the picture, off her hair, and off the name where there is room', () => {
  for (const [w, h, panel] of WINDOWS) { const f = fieldOf(w, h, panel > 0), q = restOf(f), k = f.k, seenL = f.l - 36; assert.ok(q.l >= seenL && q.r <= 1083, `${w}x${h}`); assert.ok(Math.abs((q.r - q.l) * k - slipIn(f)[0]) < 1); if (!q.over) assert.ok(q.l > f.l + TITLE[0]); }
  assert.ok(!restOf(fieldOf(1440, 900)).over); assert.ok(!restOf(fieldOf(1080, 700)).over);
});
test('six hours are the largest dab, half an hour a speck', () => {
  const t = track('a', 'b', 'c'), r = [0, 900, 1800, 3600, 10_800, 21_600, 60_000].map((s) => radius(day('2026-12-01', s ? [[t, s]] : []))); assert.deepEqual([r[2], r[3], r[4], r[5], r[6]].map((v) => Math.round(v * 10) / 10), [1.8, 2.4, 3.4, 4.8, 4.8]); for (let i = 1; i < r.length; i++) assert.ok(r[i] >= r[i - 1]);
});

test('the longest day of the month is its brightest star', () => {
  const long = day('2026-12-01', [[track('a', 'x'), 9000]]), little = day('2026-12-02', [[track('b', 'x'), 1200]]);
  assert.ok(bright(long, amount(long)) > bright(little, amount(long)));
  assert.ok(bright(long, amount(long)) <= 1);
});
