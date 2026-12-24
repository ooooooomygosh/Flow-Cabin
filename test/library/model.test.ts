import test from 'node:test';
import assert from 'node:assert/strict';
import { append, artistsOf, fit, flow, fold, hash, initials, matcher, mergeV3, mosaic, move, nameFor, ownTracks, pack, pickRows, range, rangeOf, readLibrary, resolveCabin, shelfItems, slimAlbum, sortShelf, slimTrack, sortTracks, spell, step, trackFields, whatCame, withTracks, albumFields } from '../../src/library/model.ts';
import type { Album, Track } from '../../src/shared/types.ts';
import { LOOSE, looseId } from '../../src/shared/loose.ts';
import fs from 'node:fs';

const album = (id: string, title: string, artist: string, year?: number, more: Partial<Album> = {}): Album => ({ id, source: 'local', title, artists: [artist], year, ...more });
const track = (id: string, title: string, artist = '南屏', more: Partial<Track> = {}): Track => ({ id, source: 'local', title, artists: [artist], ...more });
const ids = (a: { id: string }[]) => a.map((x) => x.id).join(' ');

test('search ignores case, width and accents, and needs every word', () => {
  const a = album('1', 'Café Días', 'Ｅｌｅｎａ Marsh', 2014), hit = (q: string) => matcher(q)(a, albumFields(a));
  assert.equal(fold('Ｃafé'), 'cafe'); assert.ok(hit('cafe')); assert.ok(hit('marsh dias')); assert.ok(hit('2014')); assert.ok(hit('  ')); assert.ok(!hit('marsh paris'));
});
test('pinyin initials find Chinese titles', () => {
  assert.equal(initials('晚风穿过旧书店'), 'wfcgjsd'); assert.equal(initials('周杰伦 Jay'), 'zjljay');
  const t = track('1', '晚风穿过旧书店', '林间放映室'); assert.ok(matcher('wfcg')(t, trackFields(t))); assert.ok(matcher('ljfys')(t, trackFields(t))); assert.ok(!matcher('w')(track('2', '海'), () => ['海']));
});
test('names are found the way they are typed: whole syllables, half of the last one, initials, a second reading', () => {
  const finds = (text: string, q: string) => matcher(q)({}, () => [text]);
  for (const q of ['wanfeng', 'wanf', 'wanfe', 'wf', 'w', 'feng', 'wan feng', 'wanfchuan', 'jiushudian']) assert.equal(finds('晚风穿过旧书店', q), q !== 'wanfchuan', q);
  for (const [text, q] of [['周杰伦', 'zhoujielun'], ['周杰伦', 'zhoujl'], ['音乐', 'yinyue'], ['快乐', 'kuaile'], ['曾轶可', 'zengyike'], ['长大', 'zhangda'], ['长路', 'changlu'], ['绿光', 'lvguang'], ['绿光', 'luguang'], ['女孩', 'nvhai'], ['第2碟', 'di2die']]) assert.ok(finds(text, q), `${q} → ${text}`);
  for (const [text, q] of [['天和', 'the'], ['晚风', 'wfeng'], ['晚风', 'wanfengx'], ['晚风', 'fw'], ['夜明けのうた', 'uta']]) assert.ok(!finds(text, q), `${q} is not ${text}`);
});
test('an apostrophe is never in the way, straight, curly or left out', () => { for (const q of ["don't stop", 'don’t', 'dont stop']) assert.ok(matcher(q)({}, () => ['Don’t Stop Me Now']), q); assert.ok(matcher("xi'an")({}, () => ['西安'])); });
test('traditional and simplified characters are the same name', () => {
  for (const [text, q] of [['周杰倫', '周杰伦'], ['陳奕迅', '陈奕迅'], ['后来', '後來'], ['周杰倫', 'zhoujielun'], ['愛樂之城', 'aiyue']]) assert.ok(matcher(q)({}, () => [text]), `${q} → ${text}`);
  assert.deepEqual(artistsOf([album('1', 'A', '周杰倫', 2000), album('2', 'B', '周杰伦', 2010)], []).map((a) => [a.name, ids(a.albums)]), [['周杰倫', '2 1']]);
});
test('the shelf holds each album once: hearted, local, built in', () => {
  const local = [album('l1', '甲', 'b'), album('l2', '乙', 'a'), album('l3', '丙', 'c')], cabin = [album('c1', '丁', 'z'), album('c2', '戊', 'y')];
  const out = shelfItems([{ ...album('l1', '旧名', 'b'), at: 5, tint: '#123456' }, { ...album('q1', '网上', 'q'), at: 9 }], local, cabin, { l3: 50, l2: 10 });
  assert.equal(ids(out), 'q1 l1 l3 l2 c1 c2'); assert.equal(out[1].title, '甲', 'a live album replaces the saved copy'); assert.equal(out[1].tint, '#123456'); assert.ok(out[1].kept && !out[2].kept);
});
test('sorting by artist, year and colour', () => {
  const s = [album('1', 'A', '张三', 2001), album('2', 'B', '阿一', 2020), album('3', 'C', '张三', 1999), album('4', 'D', '李四')];
  assert.equal(ids(sortShelf(s, 'artist')), '2 4 3 1'); assert.equal(ids(sortShelf(s, 'year')), '2 1 3 4'); assert.equal(sortShelf(s, 'recent'), s);
  const hue: Record<string, number | null> = { 1: 250, 2: null, 3: 30 }; assert.equal(ids(sortShelf(s, 'colour', (a) => (a.id in hue ? { hue: hue[a.id], light: .5 } : undefined))), '3 1 2 4', 'red, blue, grey, not read yet');
});
test('songs: owned once, sorted by column', () => {
  const a = track('a', '云', '甲', { album: 'X', no: 2, duration: 9 }), b = track('b', '安', '乙', { album: 'X', no: 1, duration: 30 }), c = track('c', '风', '丙', { album: 'W', no: 1, duration: 20 });
  assert.equal(ids(ownTracks([a, b], [album('z', 'W', '丙', 0, { tracks: [c, a] })], [b, c])), 'a b c');
  assert.equal(ids(sortTracks([a, b, c], 'title', false)), 'b c a'); assert.equal(ids(sortTracks([a, b, c], 'album', false)), 'c b a'); assert.equal(ids(sortTracks([a, b, c], 'duration', true)), 'b c a');
});
test('artists gather albums and songs, also shared ones', () => {
  const out = artistsOf([{ ...album('1', 'A', '甲', 2000), artists: ['甲', '乙'] }, album('2', 'B', '甲', 2010)], [track('t', 'x', '丙')]);
  assert.deepEqual(out.map((a) => [a.name, a.albums.length, a.tracks.length]).sort(), [['丙', 0, 1], ['乙', 1, 0], ['甲', 2, 0]].sort()); assert.equal(out.find((a) => a.name === '甲')!.albums[0].id, '2');
});
test('moving, adding, naming', () => {
  assert.deepEqual(move([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]); assert.deepEqual(move([1, 2, 3], 2, 0), [3, 1, 2]); const l = [1, 2]; assert.equal(move(l, 5, 0), l); assert.deepEqual(move([1, 2, 3], 0, 99), [2, 3, 1]);
  const r = append([track('a', 'a')], [track('a', 'a'), track('b', 'b'), track('b', 'b')]); assert.equal(r.added, 1); assert.equal(ids(r.tracks), 'a b');
  assert.equal(nameFor([track('a', 'a')], []), '新歌单'); assert.equal(nameFor([], ['新歌单', '新歌单 2']), '新歌单 3'); assert.equal(nameFor([track('a', 'a', 'x', { album: '潮汐表' }), track('b', 'b', 'x', { album: '潮汐表' })], []), '潮汐表');
});
test('playlist covers use four different sleeves', () => { assert.deepEqual(mosaic(['1', '1', '2', undefined, '3', '4', '5'].map((cover, i) => track(String(i), 't', 'a', { cover }))), ['1', '2', '3', '4']); });
test('a saved album keeps its face but not its songs', () => { const s = slimAlbum({ ...album('1', 'A', 'x'), about: '长'.repeat(900), tracks: [track('t', 't')] }, 7, '#abcdef'); assert.equal(s.tracks, undefined); assert.equal(s.trackCount, 1); assert.equal(s.about!.length, 400); assert.equal(s.at, 7); });
test('broken documents never break the shelf', () => {
  assert.deepEqual(readLibrary(null), { shelf: [], hearts: [], playlists: [] }); assert.deepEqual(readLibrary({ shelf: 'x', hearts: [null, 3, { id: 1 }], playlists: [{}] }), { shelf: [], hearts: [], playlists: [] });
  const r = readLibrary({ shelf: [album('1', 'A', 'x'), album('1', 'A', 'x')], playlists: [{ id: 'old', title: '旧', tracks: [track('t', 't'), {}] }] }, 100); assert.equal(r.shelf.length, 1); assert.equal(r.shelf[0].at, 100); assert.equal(r.playlists[0].id, 'own:old'); assert.equal(r.playlists[0].tracks.length, 1);
});
test('version 3 is added without replacing anything', () => {
  const have = readLibrary({ shelf: [{ ...album('1', '新', 'x'), at: 9 }] }), out = mergeV3(have, { albums: [album('1', '旧', 'x'), album('2', '二', 'x')], tracks: [track('t', 't')], playlists: [{ id: 'p', title: '单', tracks: [] }] }, 50);
  assert.equal(ids(out.shelf), '1 2'); assert.equal(out.shelf[0].title, '新'); assert.equal(out.hearts.length, 1); assert.equal(out.playlists.length, 1); assert.deepEqual(mergeV3(out, undefined), out);
});
test('built-in albums: addresses relative to the index or to the page', () => {
  const [a] = resolveCabin([{ id: 'cabin:x', title: 'X', artists: ['人'], cover: 'x/cover.jpg', tracks: [{ id: 'cabin:x/2', title: '二', no: 2, url: 'music/x/2.m4a' }, { id: 'cabin:x/1', title: '一', no: 1, artists: ['别人'], url: './music/x/1.m4a' }] }], 'http://127.0.0.1:5188/?mock');
  assert.equal(a.cover, 'http://127.0.0.1:5188/music/x/cover.jpg'); assert.deepEqual(a.tracks!.map((t) => [t.title, t.artists[0], t.url, t.albumId]), [['一', '别人', 'http://127.0.0.1:5188/music/x/1.m4a', 'cabin:x'], ['二', '人', 'http://127.0.0.1:5188/music/x/2.m4a', 'cabin:x']]);
  assert.equal(resolveCabin({ albums: [{ id: 'cabin:y', title: 'Y', artists: [], cover: 'cabin://app/music/y.jpg' }] }, 'cabin://app/index.html')[0].cover, 'cabin://app/music/y.jpg'); assert.deepEqual(resolveCabin('<html>', 'http://a/'), []);
});
test('albums find their songs in the snapshot', () => { const s = { folders: [], albums: [], scanning: false, tracks: [track('2', 'b', 'x', { albumId: 'a', no: 2 }), track('1', 'a', 'x', { albumId: 'a', no: 1 }), track('3', 'c', 'x', { albumId: 'b' })] }; assert.equal(ids(withTracks(album('a', 'A', 'x'), s).tracks!), '1 2'); });
test('lengths are spelled out', () => { assert.equal(spell(47 * 60 + 10), '47 分钟'); assert.equal(spell(3600), '1 小时'); assert.equal(spell(3900), '1 小时 5 分'); assert.equal(spell(4), '1 分钟'); });
test('grid geometry', () => {
  assert.deepEqual(fit(1360, 200, 20), { cols: 6, size: 210 }); assert.ok(fit(100, 200, 20).cols === 2);
  assert.deepEqual(range(0, 700, 100, 1000, 1), [0, 8]); assert.deepEqual(range(5000, 700, 100, 1000, 1), [49, 58]); assert.deepEqual(range(0, 700, 100, 0, 1), [0, 0]); assert.deepEqual(range(99999, 700, 100, 10, 1), [9, 10]); assert.deepEqual(range(-900, 700, 100, 10, 1), [0, 1]);
  assert.deepEqual(rangeOf([0, 100, 400, 450, 900], 420, 40, 0), [2, 4]); assert.deepEqual(rangeOf([0, 100, 400, 450, 900], 420, 20, 1), [1, 4]); assert.deepEqual(rangeOf([0], 0, 100, 1), [0, 0]);
  assert.deepEqual(pack([30, 30, 30, 30], 70), [0, 2, 4]); assert.deepEqual(pack([], 70), [0]); assert.deepEqual(pack([90, 30], 70), [0, 1, 2], 'a spine wider than the shelf still gets a place');
});
test('arrow keys', () => {
  assert.equal(step('ArrowRight', 0, 10, 4), 1); assert.equal(step('ArrowDown', 1, 10, 4), 5); assert.equal(step('ArrowDown', 7, 10, 4), 9, 'down from above a gap lands on the last one'); assert.equal(step('ArrowDown', 9, 10, 4), 9); assert.equal(step('ArrowUp', 2, 10, 4), 2);
  assert.equal(step('ArrowRight', 0, 10, 1), null, 'in a list left and right stay free for seeking'); assert.equal(step('End', 0, 10, 1), 9); assert.equal(step('x', 0, 10, 1), null); assert.equal(step('ArrowDown', 0, 0, 1), null);
});
test('selecting rows', () => {
  let s = pickRows(new Set(), -1, 3, { shift: false, cmd: false }); assert.deepEqual([...s.sel], [3]); s = pickRows(s.sel, s.anchor, 6, { shift: true, cmd: false }); assert.deepEqual([...s.sel], [3, 4, 5, 6]); s = pickRows(s.sel, s.anchor, 1, { shift: true, cmd: false }); assert.deepEqual([...s.sel], [1, 2, 3]);
  s = pickRows(s.sel, s.anchor, 2, { shift: false, cmd: true }); assert.deepEqual([...s.sel], [1, 3]); s = pickRows(s.sel, s.anchor, 9, { shift: false, cmd: true }); assert.deepEqual([...s.sel], [1, 3, 9]);
});
test('hash is short and stable', () => { assert.equal(hash('a'), hash('a')); assert.notEqual(hash('a'), hash('b')); assert.ok(hash('x'.repeat(5000)).length <= 14); });
test('artists share a line until it is full', () => {
  assert.deepEqual(flow([1, 2, 0, 3, 9, 1], 4).map((r) => r.map((g) => [g.i, g.col, g.span, g.lines])), [[[0, 0, 1, 1], [1, 1, 2, 1], [2, 3, 1, 1]], [[3, 0, 3, 1]], [[4, 0, 4, 3]], [[5, 0, 1, 1]]]);
  assert.deepEqual(flow([], 4), []);
});
test('what a service refused once is not written down: songs in hearts and playlists are always tried again', () => {
  const no = track('qq:1', '一', '南屏', { source: 'qq', playable: false, ref: { song: 97001, media: 'm', why: 'region' } }), clean = { id: 'qq:1', source: 'qq', title: '一', artists: ['南屏'], ref: { song: 97001, media: 'm' } };
  assert.deepEqual(slimTrack(no), clean); assert.deepEqual(append([], [no]).tracks, [clean]); assert.deepEqual(no.ref?.why, 'region', 'the list from the service keeps its dimming');
  assert.deepEqual(slimTrack({ ...no, ref: { why: 'vip', reason: '要会员' } }).ref, undefined);
  const old = readLibrary({ hearts: [{ ...no, at: 5 }], playlists: [{ id: 'own:1', title: '雨', at: 1, tracks: [no] }] }); assert.deepEqual(old.hearts, [{ ...clean, at: 5 }]); assert.deepEqual(old.playlists[0].tracks, [clean]);
});
test('whoever brings music hears what came: one song by its name, a whole record by its, and otherwise how much', () => {
  const x = looseId(''), one = track('1', '晚风', '', { albumId: x }), two = track('2', '雨后', '', { albumId: x }), a = album('a', '潮汐表', '半岛来信', 2019, { trackCount: 2 }), a1 = track('a1', '热水壶', '半岛来信', { albumId: 'a' }), a2 = track('a2', '回声', '半岛来信', { albumId: 'a' });
  const loose = album(x, LOOSE, '', undefined, { trackCount: 2 }), said = (had: string[], albums: Album[], tracks: Track[]) => whatCame(new Set(had), { albums, tracks });
  assert.equal(said([], [loose], [one])!.text, '《晚风》放上唱片架了'); assert.equal(said(['1', '2'], [loose], [one, two]), null, 'nothing new, nothing to say');
  const record = said(['1'], [a, loose], [a1, a2, one])!; assert.equal(record.text, '《潮汐表》放上唱片架了'); assert.equal(record.record, a); assert.equal(ids(record.songs), 'a1 a2');
  const both = said([], [a, loose], [a1, a2, one, two])!; assert.equal(both.text, '1 张唱片和 2 首歌放上唱片架了'); assert.equal(both.record, undefined);
  assert.equal(said([], [loose], [one, two])!.text, '2 首歌放上唱片架了', 'a sleeve of loose songs is not called a record'); assert.equal(said(['a1'], [a, loose], [a1, a2, one])!.text, '2 首歌放上唱片架了', 'one that joined its record is a song too');
});
test('the index of the built-in records says where nobody sings', () => { const cabin = resolveCabin(JSON.parse(fs.readFileSync('public/music/index.json', 'utf8')), 'http://x/'); assert.deepEqual(cabin.map((a) => [a.title, !!a.instrumental]), [['A Good Book', true], ['House in the Woods', true], ['The Simple Life', false]]); });
