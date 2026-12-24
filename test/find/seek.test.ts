import test from 'node:test';
import assert from 'node:assert/strict';
import { build, finish, news, part, seek, type Mine } from '../../src/find/seek.ts';
import type { Track } from '../../src/shared/types.ts';
import { spells, spelt, sounds } from '../../src/library/han.ts';

const song = (title: string, artist: string, album: string, id = `${title}${artist}${album}`): Track => ({ id, source: 'local', title, artists: [artist], album, albumId: `a:${album}` });
const album = (title: string, artist: string, year = 2020) => ({ id: `a:${title}`, source: 'local' as const, title, artists: [artist], year });
const MINE: Mine = {
  songs: [song('开灯', '林间放映室', '晚风穿过旧书店'), song('晚安', '林间放映室', '晚风穿过旧书店'), song('写给晚风', '南屏', '二十四节气'), song('晚风', '沈听澜', '第七个冬天'), song('Silent Wood', 'The Low Tide', '蓝色厨房'), song('回声', '沈听澜', '第七个冬天')],
  albums: [album('晚风穿过旧书店', '林间放映室', 2021), album('二十四节气', '南屏', 2023), album('第七个冬天', '沈听澜', 2024), album('蓝色厨房', 'The Low Tide', 2017)],
  lists: [{ id: 'own:1', source: 'local', title: '晚上写论文', tracks: [] }], hearts: new Set(['回声沈听澜第七个冬天']),
};
const at = finish(build(MINE)), look = (q: string) => seek(at, q), names = (q: string, kind: string) => (look(q).find((g) => g.kind === kind)?.list ?? []).map((x) => ('title' in x ? x.title : x.name));

test('the name itself comes first, then what begins with it, then what only contains it', () => { assert.deepEqual(names('晚风', 'song').slice(0, 2), ['晚风', '写给晚风']); assert.deepEqual(names('晚', 'song').slice(0, 3), ['晚安', '晚风', '写给晚风'], 'equals keep the order of the shelf'); });
test('nobody has to switch the input method', () => { for (const q of ['wanfeng', 'wf', 'wanf', 'WF']) assert.equal(names(q, 'song')[0], '晚风', q); assert.equal(names('stl', 'person')[0], '沈听澜'); });
test('a person stands first when the words are their name, with songs and records after', () => { const g = look('沈听澜'); assert.equal(g[0].kind, 'person'); assert.deepEqual(names('沈听澜', 'song'), ['回声', '晚风'], 'the one with a heart before its equal'); assert.deepEqual(names('沈听澜', 'album'), ['第七个冬天']); });
test('words may come from the song, the person and the record in any order', () => { assert.deepEqual(names('沈听澜 晚风', 'song'), ['晚风']); assert.deepEqual(names('wood low', 'song'), ['Silent Wood']); assert.deepEqual(names('冬天 回声', 'song'), ['回声']); });
test('letters that stand inside a word by chance are left out when something answers well, and shown when nothing does', () => { assert.deepEqual(names('wf', 'person'), []); assert.deepEqual(names('len', 'song'), ['Silent Wood']); const all = finish(build({ ...MINE, songs: [song('热水壶', '南屏', '二十四节气'), song('Marsh', 'Elena', 'Letters')] })), hit = seek(all, 'rsh').flatMap((g) => g.list as Track[]); assert.deepEqual(hit.map((t) => t.title), ['热水壶']); });
test('songs that are only on the record which was found say so, and take less room', () => { const songs = (q: string) => look(q).find((g) => g.kind === 'song'); assert.equal(songs('旧书店')?.aside, true); assert.equal(songs('晚风')?.aside, undefined, 'a song of that name is an answer itself'); });
test('a record is found by its year, a playlist by its name', () => { assert.deepEqual(names('2023', 'album'), ['二十四节气']); assert.deepEqual(names('写论文', 'list'), ['晚上写论文']); });
test('nothing at all is an empty list, and so is no word', () => { assert.deepEqual(look('没有这首'), []); assert.deepEqual(look('  '), []); });
test('the same song from a file and from a service stands there once', () => { const i = finish(build({ ...MINE, songs: [...MINE.songs, { ...song('晚风', '沈听澜', '第七个冬天', 'qq:1'), source: 'qq' }] })); assert.equal(seek(i, '晚风').find((g) => g.kind === 'song')!.list.filter((t) => 'title' in t && t.title === '晚风').length, 1); });
test('files without a word about them are not the same song because they are called the same', () => {
  const bare = (id: string, more: Partial<Track> = {}): Track => ({ id, source: 'local', title: '录音 1', artists: [], ...more }), found = (...songs: Track[]) => (seek(finish(build({ albums: [], lists: [], songs })), '录音')[0].list as Track[]).map((t) => t.id);
  assert.deepEqual(found(bare('a'), bare('b'), bare('c')), ['a', 'b', 'c']); assert.deepEqual(found(bare('a', { artists: ['甲'] }), bare('b', { artists: ['甲'] })), ['a', 'b'], 'by the same person, from nobody knows which record'); assert.deepEqual(found(bare('a', { artists: ['甲'], album: '夜' }), bare('b', { artists: ['甲'], album: '夜' })), ['a'], 'one record in two folders');
});
test('somebody who is only known from a list has no page, so there is no row that leads nowhere', () => {
  const i = finish(build({ ...MINE, songs: [...MINE.songs, song('远行', '周某某', '山外', 'qq:9'), song('远行二', '南屏', '山外', 'qq:8')], away: new Set(['qq:9', 'qq:8']) })), g = seek(i, '周某某'); assert.deepEqual(g.map((x) => x.kind), ['song']); assert.equal((g[0].list[0] as Track).title, '远行');
  assert.equal((seek(i, '南屏')[0].list[0] as { songs: number }).songs, 1, 'and nobody is said to have more than their page shows');
});
test('from the second service comes what is news: another song, or one that can be heard now', () => {
  const t = (id: string, title: string, playable?: false): Track => ({ ...song(title, '周杰伦', '叶惠美', id), playable }), had = new Map<string, boolean>(), ids = (l: Track[]) => news(l, had, 3).map((x) => x.id);
  assert.deepEqual(ids([t('n1', '晴天', false), t('n2', '晴天', false), t('n3', '东风破')]), ['n1', 'n3']); assert.deepEqual(ids([t('q1', '晴天'), t('q2', '晴天'), t('q3', '东风破', false), t('q4', '三年二班', false)]), ['q1', 'q4']);
  const none = new Map<string, boolean>(); news([t('a', '一'), t('b', '二')], none, 1); assert.deepEqual(news([t('c', '二')], none, 1).map((x) => x.id), ['c'], 'what found no room there is still news');
});
test('what cannot be played stands behind its equals', () => { const i = finish(build({ albums: [], lists: [], songs: [{ ...song('晚风', '甲', '一'), playable: false }, song('晚风', '乙', '二')] })); assert.equal((seek(i, '晚风')[0].list[0] as Track).artists[0], '乙'); });
test('it says how many there are, also when it shows fewer', () => { const i = finish(build({ albums: [], lists: [], songs: Array.from({ length: 200 }, (_, n) => song(`晚风 ${n}`, '甲', '一')) })), g = seek(i, '晚风', 10)[0]; assert.equal(g.list.length, 10); assert.equal(g.total, 200); });
test('the letters that answered can be marked', () => {
  const cut = (n: string, q: string) => { const p = part(n, q); return p && n.slice(...p); };
  assert.equal(cut('写给晚风', '晚风'), '晚风'); assert.equal(cut('写给晚风', 'wf'), '晚风'); assert.equal(cut('写给，晚风', 'wanf'), '晚风'); assert.equal(cut('Silent Wood', 'wood'), 'Wood'); assert.equal(cut('回声', '晚风'), null);
});
test('the stretch of syllables', () => { assert.deepEqual(spelt(sounds('写给晚风的信'), 'wanfe'), [2, 4]); assert.equal(spelt(sounds('天和'), 'the'), null); assert.equal(spells(sounds('晚风'), 'wf'), true); });
test('two thousand records, twenty thousand songs: an answer well within a frame', () => {
  const han = '晚风开灯靠窗的位置写给明天信热水壶楼下便利店云从山后来借一把伞钟表匠回声安未寄出第三个路口潮汐雨夜电车末班冬天山野来函', pick = (n: number, len: number) => Array.from({ length: len }, (_, k) => han[(n * 7 + k * 13 + (n >> 3)) % han.length]).join('');
  const albums = Array.from({ length: 2000 }, (_, i) => album(`${pick(i, 5)}${i}`, `${pick(i % 400, 3)}`)), songs = albums.flatMap((a, i) => Array.from({ length: 10 }, (_, j) => song(`${pick(i * 10 + j, 4)}${j}`, a.artists[0], a.title, `${i}/${j}`))), big = finish(build({ albums, songs, lists: [] }));
  seek(big, 'x'); const t = performance.now(); let n = 0; for (const q of ['w', 'wa', 'wan', 'wanf', '晚', '晚风', 'a', '晚 山']) { seek(big, q); n++; } const each = (performance.now() - t) / n; assert.ok(each < 40, `${each.toFixed(1)} ms`); // generous: other work may be going on. About 2 ms when the machine is quiet
});
