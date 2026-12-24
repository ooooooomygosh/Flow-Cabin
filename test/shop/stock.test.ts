import test from 'node:test';
import assert from 'node:assert/strict';
import type { Playlist, Track } from '../../src/shared/types.ts';
import type { ShelfItem } from '../../src/library/model.ts';
import { divider, draw, facts, homeOf, lastHeard, named, ofAlbum, ofList, sift, songAt, tilt, tonight, weave } from '../../src/rooms/shop/stock.ts';

const album = (id: string, title = id, artists = ['末班'], more: Partial<ShelfItem> = {}): ShelfItem => ({ id, source: 'local', title, artists, ...more } as ShelfItem);
const song = (id: string, cover?: string, duration = 60): Track => ({ id, source: 'local', title: id, artists: ['甲'], cover, duration, albumId: cover } as Track);

test('albums and playlists become sleeves, the same one every time', () => {
  const a = album('a', '雨夜电车', ['末班', '林间']); assert.equal(ofAlbum(a), ofAlbum(a)); assert.equal(ofAlbum(a).by, '末班 / 林间');
  const p = { id: 'own:1', source: 'local', title: '下雨', tracks: ['1', '2', '3', '4', '5'].map((c) => song(c, `c${c}`)) } as unknown as Playlist, l = ofList(p); assert.equal(l.kind, 'list'); assert.equal(l.covers!.length, 4); assert.notEqual(l.key, p.id);
});
test('searching looks at title and artist', () => {
  const all = [album('1', '雨夜电车'), album('2', '潮汐表', ['半岛来信']), album('3', 'Slow Weather', ['Harbour Lights'])].map(ofAlbum), hit = (q: string) => sift(all, q).map((i) => i.key).join();
  assert.equal(hit(''), '1,2,3'); assert.equal(hit('  '), '1,2,3'); assert.equal(hit('电车'), '1'); assert.equal(hit('半岛'), '2'); assert.equal(hit('slow WEATHER'), '3'); assert.equal(hit('没有'), '');
});
test('a song brings its records onto the wall, behind the ones that answer themselves', () => {
  const songs: Record<string, Track[]> = { a: [song('开灯'), song('热水壶')], b: [song('回声')], c: [song('山')], d: [] }, all = [album('a', '晚风'), album('b', '潮汐表'), album('c', '静物'), album('d', '山野来函')].map(ofAlbum), hit = (q: string) => sift(all, q, (i) => songs[i.key]).map((i) => i.key).join();
  assert.equal(hit('热水壶'), 'a'); assert.equal(hit('山'), 'd,c'); assert.equal(hit('没有这首'), ''); assert.equal(hit(''), 'a,b,c,d'); assert.ok(named(all[3], '山') && !named(all[2], '山'));
  assert.equal(songAt(songs.a, '热水壶'), 1); assert.equal(songAt(songs.a, '甲'), 0); assert.equal(songAt(songs.a, ''), -1); assert.equal(songAt(undefined, '山'), -1); assert.equal(songAt(songs.b, '山'), -1);
  assert.equal(homeOf(song('x')), null); assert.deepEqual(homeOf({ ...song('x', 'c'), album: '静物' }), { id: 'c', source: 'local', title: '静物', artists: ['甲'], cover: 'c', year: undefined });
});
test('the dividers in the crate', () => {
  const now = new Date(2026, 11, 24).getTime(), at = (y: number, m: number) => album('q', 'q', ['晚风'], { at: new Date(y, m - 1, 3).getTime(), year: 2019 }), say = (a: ShelfItem, s: Parameters<typeof divider>[1], tone?: { hue: number | null }) => divider(a, s, now, tone);
  assert.equal(say(at(2026, 11), 'recent'), '11 月'); assert.equal(say(at(2025, 3), 'recent'), '去年 3 月'); assert.equal(say(at(2022, 3), 'recent'), '2022 年'); assert.equal(say(album('q'), 'recent'), '更早');
  assert.equal(say(at(2026, 1), 'artist'), 'W'); assert.equal(say(album('q', 'q', ['The Low Tide']), 'artist'), 'T'); assert.equal(say(album('q', 'q', []), 'artist'), '无名'); assert.equal(say(at(2026, 1), 'year'), '2019'); assert.equal(say(album('q'), 'year'), '年份不详');
  assert.equal(say(album('q'), 'colour', { hue: 5 }), '红'); assert.equal(say(album('q'), 'colour', { hue: 355 }), '红'); assert.equal(say(album('q'), 'colour', { hue: 250 }), '蓝'); assert.equal(say(album('q'), 'colour', { hue: null }), '灰');
});
test('online answers are woven, every album once', () => { const [a, b, c] = ['a', 'b', 'c'].map((x) => album(x)); assert.deepEqual(weave([[a, c], [b, a]]).map((x) => x.id), ['a', 'b', 'c']); assert.deepEqual(weave([]), []); });
test('only what is known is said', () => {
  assert.equal(facts(ofAlbum(album('x'))), ''); assert.equal(facts(ofAlbum(album('y', 'y', [], { year: 2021, trackCount: 8 }))), '2021 · 8 首');
  assert.match(facts(ofAlbum(album('z', 'z', [], { year: 2021, trackCount: 8 })), Array.from({ length: 9 }, (_, i) => song(String(i), undefined, 300))), /^2021 · 9 首 · 45 分钟$/);
});
test('the record of the evening stays for the day, changes with it, and prefers what was not heard for long', () => {
  const all = Array.from({ length: 40 }, (_, i) => album(`n${i}`)), heard = lastHeard([['n1', undefined], [], ['n2', 'n1']]); assert.equal(heard.get('n1'), 1); assert.equal(heard.get('n2'), 3); assert.equal(heard.has('n3'), false);
  assert.equal(tonight([], heard, '2026-12-23'), undefined); assert.equal(tonight(all, heard, '2026-12-23'), tonight([...all].reverse(), heard, '2026-12-23'));
  const recent = new Map(all.slice(0, 20).map((a) => [a.id, 2])), got = Array.from({ length: 300 }, (_, i) => all.indexOf(tonight(all, recent, `day ${i}`)!)); assert.ok(new Set(got).size > 15); assert.ok(got.filter((i) => i < 20).length < 45, 'recently heard ones are rare');
});
test('rummaging never gives back the one in her hands', () => { for (let k = 0; k <= 10; k++) assert.notEqual(draw(['a', 'b', 'c'], 'b', k / 10), 'b'); assert.equal(draw(['a'], 'a', .5), undefined); assert.equal(draw([], null, .5), undefined); assert.equal(tilt('a'), tilt('a')); assert.ok(Math.abs(tilt('q')) <= .9); });
