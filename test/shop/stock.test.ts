import test from 'node:test';
import assert from 'node:assert/strict';
import type { Playlist, Track } from '../../src/shared/types.ts';
import type { ShelfItem } from '../../src/library/model.ts';
import { asNow, divider, facts, lastHeard, lucky, ofAlbum, ofList, tilt, weave } from '../../src/rooms/shop/stock.ts';

const album = (id: string, title = id, artists = ['末班'], more: Partial<ShelfItem> = {}): ShelfItem => ({ id, source: 'local', title, artists, ...more } as ShelfItem);
const song = (id: string, cover?: string, duration = 60): Track => ({ id, source: 'local', title: id, artists: ['甲'], cover, duration, albumId: cover } as Track);

test('albums and playlists become sleeves, the same one every time', () => {
  const a = album('a', '雨夜电车', ['末班', '林间']); assert.equal(ofAlbum(a), ofAlbum(a)); assert.equal(ofAlbum(a).by, '末班 / 林间');
  const p = { id: 'own:1', source: 'local', title: '下雨', tracks: ['1', '2', '3', '4', '5'].map((c) => song(c, `c${c}`)) } as unknown as Playlist, l = ofList(p); assert.equal(l.kind, 'list'); assert.equal(l.covers!.length, 4); assert.notEqual(l.key, p.id);
});
test('the dividers in the crate', () => {
  const now = new Date(2026, 11, 24).getTime(), at = (y: number, m: number) => album('q', 'q', ['晚风'], { at: new Date(y, m - 1, 3).getTime(), year: 2019 }), say = (a: ShelfItem, s: Parameters<typeof divider>[1], tone?: { hue: number | null }) => divider(a, s, now, tone);
  assert.equal(say(at(2026, 11), 'recent'), '11 月'); assert.equal(say(at(2025, 3), 'recent'), '去年 3 月'); assert.equal(say(at(2022, 3), 'recent'), '2022 年'); assert.equal(say(album('q'), 'recent'), '更早');
  assert.equal(say(at(2026, 1), 'artist'), 'W'); assert.equal(say(album('q', 'q', ['The Low Tide']), 'artist'), 'T'); assert.equal(say(album('q', 'q', []), 'artist'), '无名'); assert.equal(say(at(2026, 1), 'year'), '2019'); assert.equal(say(album('q'), 'year'), '年份不详');
  assert.equal(say(album('q'), 'colour', { hue: 5 }), '红'); assert.equal(say(album('q'), 'colour', { hue: 355 }), '红'); assert.equal(say(album('q'), 'colour', { hue: 250 }), '蓝'); assert.equal(say(album('q'), 'colour', { hue: null }), '灰');
});
test('what she holds follows the library: another name, other songs, gone', () => {
  const list = (title: string, ids: string[]): Playlist => ({ id: 'own:1', source: 'local', title, tracks: ids.map((x) => song(x)) }), held = ofList(list('下雨', ['1', '2', '3'])), none = () => undefined;
  const now = asNow(held, () => list('雨天', ['3']), none)!; assert.equal(now.key, held.key); assert.equal(now.title, '雨天'); assert.deepEqual(now.list!.tracks!.map((t) => t.id), ['3']);
  assert.equal(asNow(held, () => ({ ...held.list! }), none), held, 'nothing has changed: the same one'); assert.equal(asNow(held, none, none), null, 'deleted');
  const a = ofAlbum(album('a')); assert.equal(asNow(a, none, () => album('a', '新名字'))!.title, '新名字'); assert.equal(asNow(a, none, none), null, 'not on the disk any more');
  const far = ofAlbum(album('q', 'q', [], { source: 'qq' })), theirs = ofList({ id: 'qq:1', source: 'qq', title: '远' } as Playlist); assert.equal(asNow(far, none, none), far); assert.equal(asNow(theirs, none, none), theirs, 'what is on the net is still there');
});
test('online answers are woven, every album once', () => { const [a, b, c] = ['a', 'b', 'c'].map((x) => album(x)); assert.deepEqual(weave([[a, c], [b, a]]).map((x) => x.id), ['a', 'b', 'c']); assert.deepEqual(weave([]), []); });
test('only what is known is said', () => {
  assert.equal(facts(ofAlbum(album('x'))), ''); assert.equal(facts(ofAlbum(album('y', 'y', [], { year: 2021, trackCount: 8 }))), '2021 · 8 首');
  assert.match(facts(ofAlbum(album('z', 'z', [], { year: 2021, trackCount: 8 })), Array.from({ length: 9 }, (_, i) => song(String(i), undefined, 300))), /^2021 · 9 首 · 45 分钟$/);
});
test('one by chance: every record can come, and what was heard lately comes rarely', () => {
  const all = Array.from({ length: 40 }, (_, i) => ofAlbum(album(`n${i}`))), heard = lastHeard([['n1', undefined], [], ['n2', 'n1']]); assert.equal(heard.get('n1'), 1); assert.equal(heard.get('n2'), 3); assert.equal(heard.has('n3'), false);
  assert.equal(lucky([], heard, .5), undefined); assert.equal(lucky(all, heard, 0), all[0]); assert.equal(lucky(all, heard, .99999), all[39]); assert.equal(lucky(all, heard, 1), all[39]);
  const recent = new Map(all.slice(0, 20).map((a) => [a.key, 2])), got = Array.from({ length: 4000 }, (_, i) => all.indexOf(lucky(all, recent, i / 4000)!)); assert.equal(new Set(got).size, 40); assert.ok(got.filter((i) => i < 20).length < 400, 'recently heard ones are rare');
});
test('a record is always set down at the same small tilt', () => { assert.equal(tilt('a'), tilt('a')); assert.ok(Math.abs(tilt('q')) <= .9); });
