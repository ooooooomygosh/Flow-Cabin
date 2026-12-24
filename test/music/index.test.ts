import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCache } from '../../electron/music/cache.ts';
import { MusicError, describeError } from '../../electron/music/errors.ts';
import { createQueue } from '../../electron/music/http.ts';
import { createMusic } from '../../electron/music/index.ts';
import type { MusicDeps } from '../../electron/music/index.ts';
import type { OnlineSource, RawLyrics, Track } from '../../src/shared/types.ts';
import { json, neteaseSong } from './samples.ts';

const folder = async (t: TestContext) => { const d = await mkdtemp(join(tmpdir(), 'cabin-music-')); t.after(() => rm(d, { recursive: true, force: true })); return d; };
/** Reverses the bytes: enough to see whether the plain text ever reaches the disk. */
const vault = (open = true) => ({ available: () => open, encrypt: (s: string) => Buffer.from(`v10${s}`).reverse(), decrypt: (b: Buffer) => { if (!open) throw new Error('locked'); const s = Buffer.from(b).reverse().toString(); if (!s.startsWith('v10')) throw new Error('other key'); return s.slice(3); } });
const sealed = (s: string) => vault().encrypt(s).toString('base64');
const QQ = 'uin=o0123; qm_keyst=Q_H_L_secret', NE = 'MUSIC_U=ne-secret; __csrf=t';
const me = { code: 200, account: { id: 77, vipType: 0 }, profile: { userId: 77, nickname: '屋里的人', vipType: 0 } };

type Reply = (n: number) => unknown;
async function setup(t: TestContext, answers: Record<string, Reply> = {}, deps: MusicDeps & { dir?: string; local?: RawLyrics } = {}) {
  const dir = deps.dir ?? await folder(t), asked: string[] = []; let clock = 1_000_000;
  const all: Record<string, Reply> = { 'w/nuser/account/get': () => me, 'fcg_get_profile_homepage.fcg': () => ({ code: 0, data: { creator: { nick: '南屏' } } }), ...answers };
  const browser: Partial<Record<OnlineSource, string>> = {}; let left = 0;
  const music = createMusic({ userData: dir, partitionSession: () => { throw new Error('no Electron in tests'); }, localLyrics: async () => deps.local ?? null, mediaUrl: (x) => (x.source === 'local' && x.title !== '不见了' ? `cabin://media/${x.id}` : null) }, {
    vault: vault(), now: () => clock, wait: async () => {}, gap: 0, readCookies: async (s) => browser[s] ?? '', clearLogin: async (s) => { left++; delete browser[s]; }, openLogin: async () => { throw new Error('no window expected'); },
    fetch: async (url) => {
      const name = /\/weapi\/(.*)$/.exec(url)?.[1] ?? new URL(url).pathname.split('/').pop()!; asked.push(name);
      const f = all[name]; if (!f) return json({ code: 0 }); const a = f(asked.filter((x) => x === name).length); if (a instanceof Error) throw a; return a instanceof Response ? a : json(a);
    }, ...deps,
  });
  return { ...music, dir, asked, browser, count: (n: string) => asked.filter((x) => x === n).length, later: (ms: number) => { clock += ms; }, left: () => left };
}
const code = (c: string, text?: RegExp) => (e: unknown) => { assert.equal((e as MusicError).code, c, (e as Error).message); if (text) assert.match((e as Error).message, text); return true; };

test('people stay signed in from version 3', async (t) => {
  const dir = await folder(t), old = JSON.stringify({ qq: sealed(QQ), netease: sealed(NE) }); await writeFile(join(dir, 'music.json'), old);
  const m = await setup(t, {}, { dir }), a = await m.api.accounts();
  assert.deepEqual(a, [{ source: 'qq', signedIn: true, name: '南屏' }, { source: 'netease', signedIn: true, name: '屋里的人', vip: false }]);
  const file = await readFile(join(dir, 'music-accounts.json'), 'utf8'); assert.doesNotMatch(file, /secret|MUSIC_U|qm_keyst/); assert.match(file, /屋里的人/); assert.equal(await readFile(join(dir, 'music.json'), 'utf8'), old, 'the old file is left as it was');
  await rm(join(dir, 'music.json')); assert.equal((await (await setup(t, {}, { dir })).api.accounts())[0].signedIn, true, 'version 4 has its own copy');
});
test('a locked key store loses nothing', async (t) => {
  const dir = await folder(t); await writeFile(join(dir, 'music.json'), JSON.stringify({ netease: sealed(NE) }));
  assert.equal((await (await setup(t, {}, { dir, vault: vault(false) })).api.accounts())[1].signedIn, false); assert.equal((await (await setup(t, {}, { dir })).api.accounts())[1].signedIn, true);
});
test('signing in opens the window once and remembers the person', async (t) => {
  let opened = 0; const m = await setup(t, {}, { openLogin: async () => { opened++; await new Promise((r) => setTimeout(r, 5)); return NE; } });
  const [a, b] = await Promise.all([m.api.login('netease'), m.api.login('netease')]); assert.equal(opened, 1); assert.deepEqual(a, { source: 'netease', signedIn: true, name: '屋里的人', vip: false }); assert.deepEqual(b, a);
  const text = (await Promise.all((await readdir(m.dir, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => readFile(join(f.parentPath, f.name), 'utf8')))).join('\n'); assert.doesNotMatch(text, /ne-secret/, 'no cookie in clear text anywhere');
  assert.deepEqual(await m.api.logout('netease'), { source: 'netease', signedIn: false }); assert.equal(m.left(), 1); assert.equal((await m.api.accounts())[1].signedIn, false); assert.doesNotMatch(await readFile(join(m.dir, 'music-accounts.json'), 'utf8'), /屋里的人/);
});
test('closing the window is no error', async (t) => { const m = await setup(t, {}, { openLogin: async () => '' }); assert.deepEqual(await m.api.login('qq'), { source: 'qq', signedIn: false }); });
test('a sign-in the window still knows needs no window', async (t) => {
  const m = await setup(t); m.browser.netease = NE; assert.equal((await m.api.login('netease')).signedIn, true);
  const old = await setup(t, { 'w/nuser/account/get': (n) => (n === 1 ? { code: 301 } : me) }, { openLogin: async () => NE }); old.browser.netease = NE; assert.equal((await old.api.login('netease')).signedIn, true); assert.equal(old.left(), 1, 'the stale one is cleared first');
});
test('an expired sign-in says so, an unreachable service does not', async (t) => {
  const dir = await folder(t); await writeFile(join(dir, 'music.json'), JSON.stringify({ netease: sealed(NE) })); await (await setup(t, {}, { dir })).api.accounts();
  assert.deepEqual((await (await setup(t, { 'w/nuser/account/get': () => ({ code: 301 }) }, { dir })).api.accounts())[1], { source: 'netease', signedIn: false, expired: true, name: '屋里的人' });
  assert.deepEqual((await (await setup(t, { 'w/nuser/account/get': () => new TypeError('fetch failed') }, { dir })).api.accounts())[1], { source: 'netease', signedIn: true, name: '屋里的人', vip: false });
});
test('searches are remembered for ten minutes, albums for a day', async (t) => {
  const album = { code: 200, album: { id: 501, name: '纸船', size: 1 }, songs: [neteaseSong(1, '一')] }, m = await setup(t, { 'cloudsearch/pc': () => ({ code: 200, result: { songs: [neteaseSong(1, '一')], songCount: 1 } }), 'v1/album/501': (n) => (n < 2 ? album : new TypeError('fetch failed')) });
  await Promise.all([m.api.search('netease', 'track', ' 纸船 ', 0), m.api.search('netease', 'track', '纸船', 0)]); await m.api.search('netease', 'track', '纸船', 0); assert.equal(m.count('cloudsearch/pc'), 1); m.later(11 * 60_000); await m.api.search('netease', 'track', '纸船', 0); assert.equal(m.count('cloudsearch/pc'), 2);
  assert.deepEqual(await m.api.search('netease', 'album', '   ', 0), { albums: [], tracks: [], more: false }); assert.equal(m.count('cloudsearch/pc'), 2);
  await m.api.album('netease:album:501'); await m.api.album('netease:album:501'); assert.equal(m.count('v1/album/501'), 1); m.later(2 * 86_400_000); assert.equal((await m.api.album('netease:album:501')).title, '纸船', 'an old copy beats an error'); assert.equal(m.count('v1/album/501'), 2);
  await assert.rejects(m.api.album('nonsense'), code('gone', /这张专辑/)); await assert.rejects(m.api.playlist('netease:album:9'), code('gone', /这张歌单/));
});
test('dimmed songs are asked about again soon', async (t) => {
  const m = await setup(t, { 'v1/album/501': () => ({ code: 200, album: { id: 501, name: '纸船' }, songs: [neteaseSong(1, '一', { privilege: { st: -100 } })] }) }); assert.equal((await m.api.album('netease:album:501')).tracks?.[0].playable, false); m.later(11 * 60_000); await m.api.album('netease:album:501'); assert.equal(m.count('v1/album/501'), 2);
});
test('a pasted link finds exactly that', async (t) => {
  const m = await setup(t, { 'v1/album/501': () => ({ code: 200, album: { id: 501, name: '纸船', description: '很长' }, songs: [neteaseSong(1, '一'), neteaseSong(2, '二')] }), 'v3/song/detail': () => ({ code: 200, songs: [neteaseSong(1, '一')], privileges: [] }) }, { plainFetch: async () => new Response(null, { status: 302, headers: { location: 'https://music.163.com/album?id=501' } }) });
  const link = 'https://music.163.com/#/album?id=501', found = await m.api.search('netease', 'album', `分享专辑 ${link}`, 0); assert.deepEqual(found.albums.map((a) => [a.id, a.tracks, a.about]), [['netease:album:501', undefined, undefined]]); assert.equal(found.more, false);
  assert.equal((await m.api.search('netease', 'track', link, 0)).tracks.length, 2); assert.deepEqual((await m.api.search('qq', 'album', link, 0)).albums, []); assert.equal((await m.api.search('netease', 'album', 'https://music.163.com/song?id=1', 0)).albums[0].title, '纸船'); assert.equal((await m.api.album('https://163cn.tv/abc')).title, '纸船');
});
test('files resolve to their own address', async (t) => {
  const m = await setup(t), local: Track = { id: 'local:1', source: 'local', title: '一', artists: [] }; assert.deepEqual(await m.api.resolve(local, 'high'), { url: 'cabin://media/local:1' }); assert.deepEqual(await m.api.resolve({ ...local, id: 'cabin:1', source: 'cabin', url: 'music/a.ogg' }, 'high'), { url: 'music/a.ogg' });
  await assert.rejects(m.api.resolve({ ...local, title: '不见了' }, 'high'), code('gone', /移走或改名/)); await assert.rejects(m.api.resolve({ ...local, id: 'v3:x', source: 'qq' }, 'high'), code('gone'));
});
test('a song plays through the cabin', async (t) => {
  const m = await setup(t, { 'song/enhance/player/url/v1': () => ({ code: 200, data: [{ url: 'https://m8.music.126.net/a.mp3', level: 'exhigh', code: 200 }] }), 'a.mp3': () => new Response('abc', { headers: { 'content-type': 'audio/mpeg', 'content-length': '3' } }) });
  const p = await m.api.resolve({ id: 'netease:1', source: 'netease', title: '一', artists: [], ref: { fee: 8 } }, 'high'); assert.deepEqual(p, { url: 'cabin://stream/netease/1?q=high&fee=8', quality: '高品质' });
  const r = await m.handleStream(new Request(p.url)); assert.equal(await r.text(), 'abc'); assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal(m.count('song/enhance/player/url/v1'), 1);
});
test('a refused song: the account is asked before a membership is blamed', async (t) => {
  const paid: Track = { id: 'netease:1', source: 'netease', title: '一', artists: [], ref: { fee: 1 } }, no = { 'song/enhance/player/url/v1': () => ({ code: 200, data: [{ url: null, fee: 1, code: -110 }] }), 'v3/song/detail': () => ({ code: 200, songs: [neteaseSong(1, '一', { fee: 1 })], privileges: [{ id: 1, st: 0, fee: 1 }] }) };
  const who = async (answer: Reply, more: Record<string, Reply> = {}) => { const dir = await folder(t); await writeFile(join(dir, 'music.json'), JSON.stringify({ netease: sealed(NE) })); return setup(t, { ...no, ...more, 'w/nuser/account/get': answer }, { dir }); };
  const old = await who(() => ({ code: 301 })); await assert.rejects(old.api.resolve(paid, 'high'), code('login', /登录过期了/)); const n = old.count('w/nuser/account/get'); assert.equal(n, 1, 'one question is enough'); assert.equal((await old.api.accounts())[1].expired, true); assert.equal(old.count('w/nuser/account/get'), 2, 'the account list looks again at once');
  await assert.rejects((await who(() => me)).api.resolve(paid, 'high'), code('vip', /需要会员/));
  await assert.rejects((await who(() => ({ ...me, profile: { ...me.profile, vipType: 11 } }))).api.resolve(paid, 'high'), code('busy', /没给/));
  await assert.rejects((await who(() => new TypeError('fetch failed'))).api.resolve(paid, 'high'), code('vip'), 'no answer changes nothing');
  await assert.rejects((await who(() => ({ code: 301 }), { 'v3/song/detail': () => ({ code: 200, songs: [neteaseSong(1, '一')], privileges: [{ id: 1, st: -100 }] }) })).api.resolve(paid, 'high'), code('region'));
});
test('lyrics: a file beside the song first, then remembered answers', async (t) => {
  const words = { code: 200, lrc: { lyric: '[00:01.00]折一只\n[00:02.00]纸船\n[00:03.00]放水里\n[00:04.00]走远了' }, yrc: { lyric: '[1000,900](1000,900,0)折一只' } }, online: Track = { id: 'netease:1', source: 'netease', title: '一', artists: ['南屏'], duration: 200 };
  const own: RawLyrics = { format: 'lrc', text: '[00:01.00]自己写的', from: '同名文件' }, withFile = await setup(t, {}, { local: own }); assert.deepEqual(await withFile.api.lyrics({ ...online, id: 'local:1', source: 'local' }), own); assert.equal(withFile.asked.length, 0);
  const m = await setup(t, { 'song/lyric/v1': () => words }); assert.equal((await m.api.lyrics(online))?.format, 'yrc'); m.later(20 * 86_400_000); await m.api.lyrics(online); assert.equal(m.count('song/lyric/v1'), 1);
  const none = await setup(t, { 'song/lyric/v1': () => ({ code: 200, uncollected: true }), '1.ttml': () => new Response('', { status: 404 }), search: () => [], 'musicu.fcg': () => ({ code: 0, req: { code: 0, data: { body: {}, meta: { sum: 0 } } } }) }); assert.equal(await none.api.lyrics(online), null); none.later(6 * 86_400_000); await none.api.lyrics(online); assert.equal(none.count('song/lyric/v1'), 1, 'a miss is remembered'); none.later(2 * 86_400_000); await none.api.lyrics(online); assert.equal(none.count('song/lyric/v1'), 2);
  const dead = await setup(t, {}, { fetch: async () => { throw new TypeError('fetch failed'); } }); await assert.rejects(dead.api.lyrics(online), code('offline'));
  assert.equal(await m.api.lyrics({ id: 'local:2', source: 'local', title: '录音 1', artists: [] }), null, 'without a singer nothing is guessed');
});
test('better words that arrive late are there the next time', async (t) => {
  const online: Track = { id: 'netease:1', source: 'netease', title: '一', artists: ['南屏'], duration: 200 }, words = { code: 200, lrc: { lyric: '[00:01.00]折一只\n[00:02.00]纸船\n[00:03.00]放水里\n[00:04.00]走远了' } };
  const m = await setup(t, {}, { patience: 20, fetch: async (url) => { if (url.includes('song/lyric/v1')) return json(words); if (!url.includes('githubusercontent')) return new Promise<Response>(() => {}); await new Promise((r) => setTimeout(r, 60)); return new Response('<tt xmlns="x"><body/></tt>'); } });
  assert.equal((await m.api.lyrics(online))?.format, 'lrc'); await new Promise((r) => setTimeout(r, 90)); assert.equal((await m.api.lyrics(online))?.format, 'ttml');
});
test('answers from another account are dropped', async (t) => {
  let release!: () => void; const gate = new Promise<void>((r) => { release = r; }), cache = createCache(await folder(t)); let n = 0; const ask = () => cache.remember({ group: 'search-qq', key: 'a', ttl: 1000 }, async () => { const mine = ++n; await gate; return mine; });
  const first = ask(); await new Promise((r) => setTimeout(r, 5)); await cache.clear('search-qq'); const second = ask(); release(); assert.equal(await first, 1); assert.equal(await second, 2); assert.equal(await ask(), 2, 'the late first answer is not kept'); assert.equal(n, 2);
});
test('a failing request can be repeated', async (t) => {
  const cache = createCache(await folder(t)); let n = 0; const ask = () => cache.remember({ group: 'g', key: 'a', ttl: 1000 }, () => { if (!n++) throw new Error('first'); return Promise.resolve('ok'); }); await assert.rejects(ask()); assert.equal(await ask(), 'ok');
});
test('requests start apart, and playing goes first', async () => {
  let clock = 0; const starts: [string, number][] = [], add = createQueue(300, () => clock, async (ms) => { clock += ms; }), job = (name: string, urgent = false) => add(async () => { starts.push([name, clock]); }, urgent);
  await Promise.all([job('a'), job('b'), job('c'), job('play', true)]); assert.equal(starts[0][0], 'a'); assert.equal(starts[1][0], 'play'); assert.deepEqual(starts.map((s) => s[1]), [0, 300, 600, 900]);
});
test('a signed-in request never follows a redirect', async (t) => {
  const seen: (string | undefined)[] = [], m = await setup(t, {}, { fetch: async (url, init) => { if (/163|qq\.com/.test(url)) seen.push(init?.redirect); return json({ code: 200, result: {} }); } }); await m.api.search('netease', 'album', 'a', 0); await m.api.search('qq', 'album', 'a', 0).catch(() => {}); assert.ok(seen.length >= 2); assert.ok(seen.every((r) => r === 'error'));
});
test('errors cross to the page as code and words', () => { assert.deepEqual(describeError(new MusicError('vip', '这首歌需要会员')), { code: 'vip', message: '这首歌需要会员' }); assert.equal(describeError('boom').code, 'unknown'); });
