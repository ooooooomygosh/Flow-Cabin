process.env.TZ = 'Australia/Sydney'; // a place where the clocks change
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../../src/shared/types.ts';
import { addDays, addMonths, arcs, bounds, byAlbum, dayFrom, dayOf, daysIn, emptyMonth, hit, isBlank, leading, place, putFocus, putPlay, readMonth, replay, seeded, sleeveRows, setTint, slim, summary, sums, tidy, PLAIN, type FocusSpan, type MonthDoc } from '../../src/days/model.ts';

const at = (m: number, d: number, h: number, min = 0, s = 0) => new Date(2026, m - 1, d, h, min, s).getTime();
const track = (id: string, o: Partial<Track> = {}): Track => ({ id, source: 'local', title: id, artists: ['南屏'], album: '二十四节气', albumId: 'local:24', cover: 'cabin://cover/1', duration: 240, ...o });
const span = (t: number, sec: number, o: Partial<FocusSpan> = {}): FocusSpan => ({ at: t, sec, note: '', planned: 1500, finished: true, ...o });
const G = { songs: [.385, .875], gold: [.905, .952] } as { songs: [number, number]; gold: [number, number] };

test('a day begins at four, so a late night belongs to the evening before', () => {
  assert.equal(dayOf(at(12, 23, 3, 59, 59)), '2026-12-22'); assert.equal(dayOf(at(12, 23, 4)), '2026-12-23'); assert.equal(dayOf(at(12, 23, 23, 59)), '2026-12-23');
  assert.equal(dayOf(new Date(2027, 0, 1, 2).getTime()), '2026-12-31', 'and new year begins at four as well'); assert.equal(dayOf(at(3, 1, 1)), '2026-02-28');
});

test('days on which the clocks change are 23 and 25 hours long and still fill the ring once', () => {
  const hours = (k: string) => { const [a, b] = bounds(k); return (b - a) / 36e5; };
  assert.equal(hours('2026-12-23'), 24); assert.equal(hours('2026-04-04'), 25); assert.equal(hours('2026-10-03'), 23);
  for (const k of ['2026-04-04', '2026-10-03', '2026-12-31']) { const [a, b] = bounds(k); assert.equal(place(k, a), 0); assert.equal(place(k, b), 1); assert.equal(dayOf(a), k); assert.equal(dayOf(b - 1), k); assert.equal(dayOf(b), addDays(k, 1)); }
});

test('walking over days and months', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2026-03-01', -1), '2026-02-28'); assert.equal(addMonths('2026-01', -1), '2025-12'); assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(daysIn('2028-02').length, 29); assert.equal(daysIn('2026-12').at(-1), '2026-12-31'); assert.equal(leading('2026-12'), 1); assert.equal(leading('2026-06'), 0); assert.equal(leading('2026-11'), 6);
});

test('plays under twenty seconds are not kept', () => {
  const doc = putPlay(emptyMonth(), at(12, 23, 9), 19.9, track('a')); assert.deepEqual(doc.days, {}); assert.deepEqual(doc.tracks, {});
});

test('a song still sounding is written again and again as one play', () => {
  let doc = emptyMonth(); const t = at(12, 23, 9); for (const s of [20, 40, 61.4]) doc = putPlay(doc, t, s, track('a')); doc = putPlay(doc, t - 5e5, 200, track('b'), '#aa5533');
  assert.deepEqual(doc.days['2026-12-23'].p, [[t - 5e5, 200, 'b'], [t, 61, 'a']]); const d = dayFrom(doc, '2026-12-23'); assert.equal(d.plays[0].tint, '#aa5533'); assert.equal(d.plays[1].tint, PLAIN); assert.ok(!('tint' in d.plays[0].track));
  doc = tidy(putPlay(doc, t, 0, track('a'))); assert.deepEqual(doc.days['2026-12-23'].p.map((p) => p[2]), ['b'], 'taken back when it turns out to have been too short'); assert.ok(!doc.tracks.a);
});

test('a track is written once a month and keeps what is needed to play it again', () => {
  let doc = emptyMonth(); const t = track('qq:1', { source: 'qq', ref: { mid: 'x' }, gain: -6, no: 3, genre: 'folk', year: 2020 }); for (let i = 0; i < 9; i++) doc = putPlay(doc, at(12, 1 + i, 20), 100, t, '#123456');
  assert.deepEqual(Object.keys(doc.tracks), ['qq:1']); assert.deepEqual(slim(t), { id: 'qq:1', source: 'qq', title: 'qq:1', artists: ['南屏'], album: '二十四节气', albumId: 'local:24', cover: 'cabin://cover/1', duration: 240, gain: -6, ref: { mid: 'x' } });
});

test('a colour that arrives late renews only the days that play the song', () => {
  let doc = putPlay(putPlay(emptyMonth(), at(12, 2, 9), 100, track('a')), at(12, 3, 9), 100, track('b')); const next = setTint(doc, 'a', '#7b2d2b');
  assert.notEqual(next.days['2026-12-02'], doc.days['2026-12-02']); assert.equal(next.days['2026-12-03'], doc.days['2026-12-03']); assert.equal(setTint(next, 'a', '#7b2d2b'), next); assert.equal(setTint(doc, 'zz', '#fff'), doc);
});

test('focus under a minute is not kept, pauses are', () => {
  let doc = putFocus(emptyMonth(), span(at(12, 23, 9), 59)); assert.deepEqual(doc.days, {});
  doc = putFocus(doc, span(at(12, 24, 2), 600, { note: '夜里', parts: [[at(12, 24, 2), 300], [at(12, 24, 3), 300]] })); doc = putFocus(doc, span(at(12, 23, 9), 1500, { parts: [[at(12, 23, 9), 1500]] }));
  const f = dayFrom(doc, '2026-12-23').focus; assert.deepEqual(f.map((x) => x.sec), [1500, 600]); assert.equal(f[0].parts, undefined); assert.equal(f[1].parts!.length, 2);
});

test('a damaged document loses only its damaged parts', () => {
  const good = putFocus(putPlay(emptyMonth(), at(12, 23, 9), 100, track('a')), span(at(12, 23, 9), 900)), raw = JSON.parse(JSON.stringify(good)) as MonthDoc & { days: Record<string, unknown> };
  assert.deepEqual(readMonth(raw), good);
  const d = raw.days['2026-12-23'] as { p: unknown[]; f: unknown[] }; d.p.push(null, [1], [at(12, 23, 9), 'x', 'a'], [at(12, 23, 10), 50, 'gone']); d.f.push(7, { at: 'x' }, { at: at(12, 23, 12), sec: 80 }); raw.days['bad key'] = { p: [], f: [] }; (raw.tracks as Record<string, unknown>).z = 'no';
  const r = readMonth(raw); assert.equal(r.days['2026-12-23'].p.length, 1); assert.equal(r.days['2026-12-23'].f.length, 2); assert.deepEqual(r.days['2026-12-23'].f[1], { at: at(12, 23, 12), sec: 80, note: '', planned: null, finished: false }); assert.deepEqual(Object.keys(r.days), ['2026-12-23']);
  for (const bad of [null, undefined, 3, [], 'x', { days: [] }]) assert.deepEqual(readMonth(bad), emptyMonth());
});

test('songs gather under their album, longest first', () => {
  let doc = emptyMonth(); const t = at(12, 23, 9);
  doc = putPlay(doc, t, 100, track('a')); doc = putPlay(doc, t + 2e5, 100, track('b')); doc = putPlay(doc, t + 4e5, 150, track('solo', { album: undefined, albumId: undefined })); doc = putPlay(doc, t + 6e5, 30, track('x', { albumId: undefined, album: '无号', artists: ['甲'] })); doc = putPlay(doc, t + 8e5, 30, track('y', { albumId: undefined, album: '无号', artists: ['甲'] }));
  const day = dayFrom(doc, '2026-12-23'), h = byAlbum(day.plays); assert.deepEqual(h.map((x) => [x.title, x.sec]), [['二十四节气', 200], ['solo', 150], ['无号', 60]]);
  const s = summary([day, dayFrom(doc, '2026-12-24')]); assert.equal(s.top!.title, '二十四节气'); assert.equal(s.heard, 410); assert.equal(s.focus, 0); assert.deepEqual(sums(day), { heard: 410, focus: 0 }); assert.ok(isBlank(dayFrom(doc, '2026-12-24'))); assert.equal(summary([]).top, undefined);
});

test('playing a day again: loops of one song become one, the order stays', () => {
  let doc = emptyMonth(); const t = at(12, 23, 9); ['a', 'a', 'a', 'b', 'a', 'c'].forEach((id, i) => { doc = putPlay(doc, t + i * 3e5, 200, track(id)); });
  const { plays } = dayFrom(doc, '2026-12-23'); assert.deepEqual(replay(plays).tracks.map((x) => x.id), ['a', 'b', 'a', 'c']); assert.equal(replay(plays, 2).index, 0); assert.equal(replay(plays, 3).index, 1); assert.equal(replay(plays, 5).index, 3); assert.deepEqual(replay([]), { tracks: [], index: 0 });
});

test('arcs lie at their hour and stop at four', () => {
  let doc = putPlay(emptyMonth(), at(12, 23, 10), 3600, track('a')); doc = putPlay(doc, at(12, 24, 3, 50), 1200, track('b')); doc = putFocus(doc, span(at(12, 23, 16), 3600, { parts: [[at(12, 23, 16), 1800], [at(12, 23, 17), 1800]] }));
  const l = arcs(dayFrom(doc, '2026-12-23')); assert.deepEqual(l.map((x) => x.kind), ['play', 'play', 'focus', 'focus']); assert.equal(l[0].a, .25); assert.ok(Math.abs(l[0].b - 7 / 24) < 1e-9); assert.equal(l[1].b, 1); assert.equal(l[2].a, .5);
});

test('pointing finds the song or the session, also when the record has turned', () => {
  let doc = putPlay(emptyMonth(), at(12, 23, 10), 240, track('a')); doc = putPlay(doc, at(12, 23, 10, 4), 240, track('b')); doc = putFocus(doc, span(at(12, 23, 22), 3000)); const l = arcs(dayFrom(doc, '2026-12-23'));
  const p = (f: number, r: number, turn = 0) => hit(l, Math.sin(f * 2 * Math.PI + turn) * r, -Math.cos(f * 2 * Math.PI + turn) * r, turn, G);
  const min = 1 / 1440; assert.equal(p(.25 + 2 * min, .6)?.i, 0); assert.equal(p(.25 + 6 * min, .6)?.i, 1); assert.equal(p(.25 + 6 * min, .6, 4.1)?.i, 1); assert.equal(p(.25 - 3 * min, .6)?.i, 0, 'a near miss still counts'); assert.equal(p(.25 - 20 * min, .6), null);
  assert.equal(p(.75 + 10 * min, .93)?.kind, 'focus'); assert.equal(p(.75 + 10 * min, .6), null); assert.equal(p(.25 + 2 * min, .2), null, 'the label is not a song');
});

test('sleeves leave the focus list in sight', () => {
  assert.equal(sleeveRows(13, 6, 154, 8, 611), 2, 'an ordinary window shows two rows'); assert.equal(sleeveRows(13, 5, 147, 8, 411), 1, 'a low one shows one');
  assert.equal(sleeveRows(13, 7, 179, 8, 791), 2, 'both fit'); assert.equal(sleeveRows(13, 6, 154, 1, 611), 3, 'one short session leaves room for every row'); assert.equal(sleeveRows(40, 6, 154, 1, 611), 2);
  assert.equal(sleeveRows(60, 6, 154, 0, 411), 10, 'without a focus list nothing is hidden'); assert.equal(sleeveRows(3, 6, 154, 20, 411), 1); assert.equal(sleeveRows(0, 6, 154, 2, 411), 0);
});

test('a song always cuts the same groove', () => {
  const a = seeded('local:1'), b = seeded('local:1'), c = seeded('local:2'), n = Array.from({ length: 50 }, () => a()); assert.deepEqual(n, Array.from({ length: 50 }, () => b())); assert.notDeepEqual(n, Array.from({ length: 50 }, () => c())); assert.ok(n.every((x) => x >= 0 && x < 1)); assert.ok(new Set(n).size > 45);
});
