import test from 'node:test';
import assert from 'node:assert/strict';
import { createNetease, day, mapAlbum, mapLyrics, mapSong } from '../../electron/music/netease.ts';
import { json, neteaseSong } from './samples.ts';

type Answer = unknown | ((init: RequestInit) => unknown);
function service(answers: Record<string, Answer>, cookie = '') {
  const asked: { path: string; cookie: string }[] = [];
  const netease = createNetease({
    cookie: async () => cookie, uid: async () => (cookie ? '77' : undefined), now: () => 1000,
    fetch: async (url, init = {}) => {
      const path = url.split('/weapi/')[1]; asked.push({ path, cookie: (init.headers as Record<string, string>).Cookie });
      assert.match(String(init.body), /^params=[^&]+&encSecKey=[\da-f]{256}$/, 'nothing readable leaves the machine');
      const a = answers[path]; if (a === undefined) return json({ code: 404 }); if (a instanceof Response) return a; return json(typeof a === 'function' ? a(init) : a);
    },
  });
  return { netease, asked };
}
const code = (c: string, text?: RegExp) => (e: unknown) => { assert.equal((e as { code: string }).code, c); if (text) assert.match((e as Error).message, text); return true; };

test('a song row', () => {
  assert.deepEqual(mapSong(neteaseSong(11, '折'), 500), {
    id: 'netease:11', source: 'netease', title: '折', artists: ['南屏', '林间'], album: '纸船', albumId: 'netease:album:501',
    cover: `cabin://img/?u=${encodeURIComponent('https://p3.music.126.net/abc==/137.jpg?param=500y500')}`, duration: 200.146, no: 1, disc: 1, ref: { fee: 8 },
  });
  const shut = mapSong(neteaseSong(11, '折', { privilege: { st: -100 } }), 500); assert.equal(shut?.playable, false); assert.equal(shut?.ref?.why, 'region');
  assert.equal(mapSong(neteaseSong(11, '折', { privilege: { st: -200 } }), 500)?.ref?.why, 'gone'); assert.equal(mapSong(neteaseSong(11, '折', { cd: '2' }), 500)?.disc, 2);
  assert.equal(mapSong({ id: 0, name: '' }, 500), null); assert.equal(mapSong(null, 500), null);
});
test('release days are Chinese days', () => {
  assert.equal(day(1469462400000), '2016-07-26'); assert.equal(day(0), undefined); assert.equal(day(null), undefined);
  assert.equal(mapAlbum({ id: 5, name: 'x', publishTime: -315648000000 }, 500)?.released, '1960-01-01', 'before 1970');
});
test('an album opens with sorted songs, notes and label', async () => {
  const { netease } = service({ 'v1/album/501': { code: 200, album: { id: 501, name: '纸船', artists: [{ name: '南屏' }], picUrl: 'https://p3.music.126.net/abc==/137.jpg', publishTime: 1469462400000, company: '小屋唱片', description: ' 第一句<br>第二句 &amp; 更多 ', size: 3 }, songs: [neteaseSong(13, '丙', { cd: '2', no: 1 }), neteaseSong(12, '乙', { no: 2 }), neteaseSong(11, '甲')] } });
  const a = await netease.album('501');
  assert.deepEqual(a.tracks?.map((t) => t.title), ['甲', '乙', '丙']); assert.equal(a.label, '小屋唱片'); assert.equal(a.about, '第一句\n第二句 & 更多'); assert.equal(a.released, '2016-07-26'); assert.equal(a.trackCount, 3);
  assert.match(a.cover ?? '', /800y800/); assert.equal(a.tracks?.[0].cover, a.cover); assert.equal(a.tracks?.[0].year, 2016);
  await assert.rejects(netease.album('9'), code('gone', /这张专辑/));
});
test('search pages', async () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => neteaseSong(i + 1, `歌${i}`));
  const { netease } = service({ 'cloudsearch/pc': { code: 200, result: { songs: rows(30), songCount: 31 } } });
  const first = await netease.search('track', '纸船', 0); assert.equal(first.tracks.length, 30); assert.equal(first.more, true); assert.deepEqual(first.albums, []);
  assert.equal((await netease.search('track', '纸船', 1)).more, false);
  assert.deepEqual(await service({ 'cloudsearch/pc': { code: 200, result: {} } }).netease.search('album', '没有', 0), { albums: [], tracks: [], more: false });
});
test('a playlist keeps its order and skips songs that vanished', async () => {
  const { netease, asked } = service({ 'v6/playlist/detail': { code: 200, playlist: { id: 9, name: '雨天', trackCount: 3, trackIds: [{ id: 3 }, { id: 1 }, { id: 2 }] } }, 'v3/song/detail': { code: 200, songs: [neteaseSong(1, '一'), neteaseSong(3, '三', { privilege: undefined })], privileges: [{ id: 3, st: -100 }, { id: 1, st: 0 }] } });
  const p = await netease.playlist('9'); assert.deepEqual(p.tracks?.map((t) => t.title), ['三', '一']); assert.equal(p.tracks?.[0].playable, false); assert.equal(p.id, 'netease:playlist:9'); assert.equal(asked.length, 2);
});
test('sound falls back by quality and reports previews', async () => {
  const url = (more: Record<string, unknown>) => ({ code: 200, data: [{ id: 1, url: null, fee: 8, code: 404, ...more }] });
  let n = 0; const steps = [url({}), url({ url: 'http://m8.music.126.net/a.mp3', level: 'exhigh', br: 320000, expi: 1200, code: 200, gain: -6.1, peak: 1 })];
  assert.deepEqual(await service({ 'song/enhance/player/url/v1': () => steps[n++] }).netease.stream('1', 'lossless', {}), { urls: ['https://m8.music.126.net/a.mp3', 'http://m8.music.126.net/a.mp3'], quality: '高品质', expires: 1201000, gain: -6.1, peak: 1 });
  assert.equal(n, 2);
  const cut = await service({ 'song/enhance/player/url/v1': url({ url: 'https://m8.music.126.net/a.mp3', fee: 1, code: 200, level: 'standard', freeTrialInfo: { start: 30, end: 60 } }) }).netease.stream('1', 'high', {});
  assert.deepEqual(cut.trial, { from: 30, to: 60 });
  const older = await service({ 'song/enhance/player/url/v1': { code: -460 }, 'song/enhance/player/url': url({ url: 'https://m8.music.126.net/b.mp3', br: 128000, code: 200 }) }).netease.stream('1', 'standard', {});
  assert.equal(older.quality, '标准');
});
test('a song without an address says why', async () => {
  const why = (song: Record<string, unknown>, cookie = 'MUSIC_U=x', data: Record<string, unknown> = {}) => service({ 'song/enhance/player/url/v1': { code: 200, data: [{ id: 1, url: null, code: 404, ...data }] }, 'v3/song/detail': { code: 200, songs: [neteaseSong(1, '一', song)], privileges: [{ id: 1, st: 0, ...(song.privilege as object ?? {}) }] } }, cookie).netease.stream('1', 'high', {});
  await assert.rejects(why({ fee: 1 }), code('vip', /需要会员/)); await assert.rejects(why({ fee: 4 }), code('vip', /购买专辑/)); await assert.rejects(why({ fee: 1 }, ''), code('login', /登录网易云音乐后才能放这首/));
  await assert.rejects(why({ privilege: { st: -100 } }), code('region')); await assert.rejects(why({ privilege: { st: -200 } }), code('gone')); await assert.rejects(why({ fee: 8 }), code('region'));
  await assert.rejects(service({ 'song/enhance/player/url/v1': { code: 200, data: [{ url: null }] }, 'v3/song/detail': { code: 200, songs: [], privileges: [] } }, 'MUSIC_U=x').netease.stream('1', 'high', {}), code('gone'));
});
test('service answers become error codes', async () => {
  const album = (a: Answer, cookie = '') => service({ 'v1/album/1': a }, cookie).netease.album('1');
  await assert.rejects(album({ code: 301 }, 'MUSIC_U=x'), code('login', /过期/)); await assert.rejects(album({ code: 301 }), code('login', /登录网易云音乐后才能/)); await assert.rejects(album({ code: -460 }), code('busy')); await assert.rejects(album(new Response('<html>', { status: 200 })), code('busy')); await assert.rejects(album(new Response('', { status: 502 })), code('busy'));
  const dead = (error: unknown) => createNetease({ cookie: async () => '', uid: async () => undefined, fetch: async () => { throw error; } }).album('1');
  await assert.rejects(dead(new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } })), code('offline', /连不上网易云音乐/)); await assert.rejects(dead(new DOMException('x', 'TimeoutError')), code('busy', /没有回应/)); await assert.rejects(dead(new Error('net::ERR_INTERNET_DISCONNECTED')), code('offline'));
});
test('the account', async () => {
  const me = { code: 200, account: { id: 77, vipType: 0 }, profile: { userId: 77, nickname: '屋里的人', avatarUrl: 'http://p1.music.126.net/a==/1.jpg', vipType: 11 } };
  const { netease, asked } = service({ 'w/nuser/account/get': me }, 'MUSIC_U=x; __csrf=t'), a = await netease.account();
  assert.ok(a.state === 'ok'); assert.deepEqual({ ...a.profile, avatar: !!a.profile.avatar }, { uid: '77', name: '屋里的人', avatar: true, vip: true }); assert.equal(asked[0].cookie, 'os=pc; MUSIC_U=x; __csrf=t');
  assert.equal((await service({ 'w/nuser/account/get': { code: 200, account: null, profile: null } }, 'MUSIC_U=x').netease.account()).state, 'expired');
  const again = await service({ 'w/nuser/account/get': json(me, { headers: { 'set-cookie': `MUSIC_U=${'a'.repeat(40)}; Path=/` } }) }, 'MUSIC_U=x').netease.account(); assert.equal(again.state === 'ok' && again.renewed, `MUSIC_U=${'a'.repeat(40)}`);
  await assert.rejects(service({}, '').netease.mine(), code('login', /看到你的收藏/));
  const mine = await service({ 'album/sublist': { code: 200, data: [{ id: 501, name: '纸船', artists: [{ name: '南屏' }], size: 9 }], hasMore: false }, 'user/playlist': { code: 200, playlist: [{ id: 9, name: '雨天', trackCount: 4 }], more: false } }, 'MUSIC_U=x').netease.mine();
  assert.equal(mine.albums[0].id, 'netease:album:501'); assert.equal(mine.playlists[0].trackCount, 4);
});
test('words: timing, translation, writers and silence', () => {
  const credits = '{"t":0,"c":[{"tx":"作词: "},{"tx":"南屏"}]}\n', yrc = '[1000,1600](1000,300,0)折(1300,200,0)一\n[3200,900](3200,250,0)放', lrc = '[00:01.00]折一\n[00:03.20]放\n[00:05.00]它\n[00:07.00]走';
  assert.deepEqual(mapLyrics({ code: 200, yrc: { lyric: credits + yrc }, lrc: { lyric: credits + lrc }, ytlrc: { lyric: '[1000,1600]Fold one\n[3200,900]//' }, romalrc: { lyric: '[00:01.00]zhe yi' } }), { format: 'yrc', text: yrc, translation: '[00:01.00]Fold one', roman: '[00:01.00]zhe yi', from: '网易云' });
  assert.deepEqual(mapLyrics({ lrc: { lyric: credits + lrc }, tlyric: { lyric: '' } }), { format: 'lrc', text: lrc, from: '网易云' });
  assert.deepEqual(mapLyrics({ lrc: { lyric: '第一行\n第二行\n第三行' } }), { format: 'plain', text: '第一行\n第二行\n第三行', from: '网易云' });
  for (const quiet of [{ pureMusic: true }, { nolyric: true }, { lrc: { lyric: '[00:00.00]作曲 : 南屏\n[00:05.00]纯音乐，请欣赏' } }]) assert.equal(mapLyrics(quiet)?.format, 'instrumental');
  assert.equal(mapLyrics({ uncollected: true }), null); assert.equal(mapLyrics({ lrc: { lyric: credits } }), null); assert.equal(mapLyrics({ lrc: { lyric: '[00:00.00]暂无歌词' } }), null);
});
