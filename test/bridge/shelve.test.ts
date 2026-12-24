import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash, shelve, type Loose } from '../../src/bridge/shelve.ts';
import { isLoose, recordId } from '../../src/shared/loose.ts';

let n = 0;
const s = (o: { title?: string; artist?: string; album?: string; no?: number; disc?: number; dir?: string; albumArtist?: string; cover?: string }): Loose => ({ dir: o.dir ?? '', albumArtist: o.albumArtist, track: { id: `local:${++n}`, source: 'local', title: o.title ?? `歌 ${n}`, artists: o.artist ? [o.artist] : [], album: o.album, no: o.no, disc: o.disc, cover: o.cover } });

test('one album across CD folders, sorted by disc and number, one cover for all', () => {
  const { albums } = shelve([s({ album: '长夜', dir: '乐/长夜/CD2', no: 1, artist: '甲' }), s({ album: '长夜', dir: '乐/长夜/CD1', no: 2, artist: '甲', cover: 'c' }), s({ album: '长夜', dir: '乐/长夜/CD1', no: 1, artist: '甲' })]);
  assert.equal(albums.length, 1); assert.deepEqual(albums[0].tracks!.map((t) => [t.disc, t.no]), [[1, 1], [1, 2], [2, 1]]); assert.ok(albums[0].tracks!.every((t) => t.cover === 'c' && t.albumId === albums[0].id)); assert.deepEqual(albums[0].artists, ['甲']);
});
test('same title by two artists stays two albums', () => { assert.equal(shelve([s({ album: '同名专辑', albumArtist: '甲' }), s({ album: '同名专辑', albumArtist: '乙' })]).albums.length, 2); });
test('guests do not take over the sleeve, a compilation is 群星', () => {
  assert.deepEqual(shelve([s({ album: 'A', dir: 'x', artist: '甲' }), s({ album: 'A', dir: 'x', artist: '甲' }), s({ album: 'A', dir: 'x', artist: '乙' })]).albums[0].artists, ['甲']);
  assert.deepEqual(shelve([s({ album: 'B', dir: 'y', artist: '甲' }), s({ album: 'B', dir: 'y', artist: '乙' }), s({ album: 'B', dir: 'y', artist: '丙' })]).albums[0].artists, ['群星']);
});
test('folders stand in for missing album tags', () => {
  assert.equal(shelve([s({ dir: '音乐/夏天' })]).albums[0].title, '夏天');
  assert.equal(shelve([s({ dir: '夏天', no: 1 }), s({ dir: '夏天', no: 2 })]).albums[0].title, '夏天');
});
test('songs without a record share one sleeve, those of a folder one with its name', () => {
  const one = shelve([s({ title: '一首歌', artist: '甲', no: 3, cover: 'c' })]); assert.deepEqual(one.albums.map((a) => [a.title, a.artists, a.cover, a.trackCount]), [['零散的歌', ['甲'], 'c', 1]]);
  const [t] = one.tracks; assert.equal(t.albumId, one.albums[0].id); assert.ok(isLoose(t.albumId)); assert.equal(recordId(t), undefined); assert.equal(t.album, undefined, 'the song has no record, and the search for its words should not think so'); assert.equal(t.no, undefined);
  const g = shelve([s({ title: '乙歌', artist: '乙', cover: 'x' }), s({ title: '甲歌', artist: '甲', cover: 'y' }), s({ dir: '下载' }), s({ dir: '下载', no: 1 }), s({ dir: '下载', album: '长夜', artist: '甲' })]);
  assert.deepEqual(g.albums.map((a) => [a.title, a.artists.join(), a.cover, a.trackCount]).sort(), [['下载', '', undefined, 2], ['长夜', '甲', undefined, 1], ['零散的歌', '', undefined, 2]].sort()); assert.ok(g.tracks.every((t) => g.albums.some((a) => a.id === t.albumId)), 'every song stands on the shelf');
  const all = g.albums.find((a) => a.title === '零散的歌')!; assert.deepEqual(all.tracks!.map((t) => [t.title, t.cover]), [['甲歌', 'y'], ['乙歌', 'x']], 'each keeps its own picture'); assert.equal(all.id, one.albums[0].id, 'the next song joins the same sleeve');
});
test('ids are stable and different', () => { assert.equal(hash('a|1'), hash('a|1')); assert.equal(new Set(Array.from({ length: 5000 }, (_, i) => hash(`音乐/专辑/${i}.mp3|${i}`))).size, 5000); });
test('any number of loose songs fits into one sleeve', () => { assert.equal(shelve(Array.from({ length: 150_000 }, () => s({ title: '歌', dir: '下载' }))).tracks.length, 150_000); });
