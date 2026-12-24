import test from 'node:test';
import assert from 'node:assert/strict';
import type { Account, Album, OnlineSource, SearchPage } from '../../src/shared/types.ts';

// Two services that know who is signed in, and a note of everything they were asked. `slow` holds an answer back until it is let go.
const album = (id: string, title: string): Album => ({ id, source: id.split(':')[0] as OnlineSource, title, artists: ['南屏'] });
const who: Record<OnlineSource, string | null> = { qq: null, netease: null }, asked: string[] = []; let slow: Promise<unknown> | null = null, trouble: Error | null = null, closed = false;
const account = (source: OnlineSource): Account => ({ source, signedIn: !!who[source], ...(who[source] && { name: who[source]! }) });
const after = async <T,>(v: T): Promise<T> => { if (slow) await slow; return v; };
Object.assign(globalThis, { addEventListener() {}, window: { cabin: { store: { load: async () => ({}), save: async () => {} }, music: {
  sources: ['qq', 'netease'],
  accounts: () => { asked.push('accounts'); return after([account('qq'), account('netease')]); },
  login: async (s: OnlineSource) => { if (trouble) throw trouble; if (!closed) who[s] = '阿遥'; return account(s); },
  logout: async (s: OnlineSource) => { if (trouble) throw trouble; who[s] = null; return account(s); },
  search: (s: OnlineSource, kind: string, q: string): Promise<SearchPage> => { asked.push(`${s} ${kind} ${q}`); return after({ albums: kind === 'album' ? [album(`${s}:album:1`, `${q} ${who[s]}`)] : [], tracks: [], more: false }); },
  mine: (s: OnlineSource) => { asked.push(`${s} mine`); return after({ albums: [album(`${s}:album:9`, `${who[s]}的收藏`)], playlists: [] }); },
} } } });
const { checkAccounts, connected, loadMine, remote, search, signIn, signOut } = await import('../../src/library/remote.ts'), { on } = await import('../../src/lib/bus.ts');
const said: string[] = []; on('toast', (t) => said.push(t.text));
const rest = () => new Promise((r) => setTimeout(r, 5)), since = (f: () => unknown) => { asked.length = 0; f(); return rest().then(() => [...asked]); }, found = (s: OnlineSource) => remote.get().sides[s]?.album.list.map((a) => a.title).join();
const held = () => { let go = () => {}; slow = new Promise<void>((r) => { go = r; }); return async () => { slow = null; go(); await rest(); }; };

test('the search knows of a sign-in the moment it is done, and of a sign-out as well', async () => {
  assert.equal(await checkAccounts(), true); assert.deepEqual(connected(), []); assert.deepEqual(await since(() => search('晚风')), [], 'nobody to ask');
  assert.deepEqual(await since(() => void signIn('qq')), ['qq mine'], 'the lists come along, the accounts are not asked for again'); assert.deepEqual(connected(), ['qq']); assert.deepEqual(said.splice(0), ['QQ 音乐登录好了']); assert.equal(remote.get().mine.qq?.albums[0].title, '阿遥的收藏');
  assert.deepEqual(await since(() => search('晚风')), ['qq album 晚风', 'qq track 晚风'], 'the same words as before are asked now'); assert.equal(found('qq'), '晚风 阿遥');
  await signOut('qq'); assert.deepEqual(connected(), []); assert.equal(remote.get().mine.qq, undefined); assert.deepEqual(remote.get().sides, {}); assert.deepEqual(await since(() => search('晚风')), []); assert.deepEqual(said, []);
});
test('somebody else on the same service gets their own answers, and the other service keeps its own', async () => {
  await signIn('netease'); await signIn('qq'); search('纸船'); await rest(); assert.equal(found('qq'), '纸船 阿遥'); const theirs = remote.get().mine.netease;
  await signOut('qq'); assert.equal(remote.get().mine.netease, theirs); assert.deepEqual(await since(() => search('纸船')), [], 'the service that stays has answered these words before'); assert.equal(found('netease'), '纸船 阿遥'); assert.equal(found('qq'), undefined);
  await signIn('qq'); who.qq = '小满'; assert.deepEqual(await since(() => search('纸船')), ['qq album 纸船', 'qq track 纸船']); assert.equal(found('qq'), '纸船 小满');
});
test('what was asked before a sign-out and answers after it is dropped', async () => {
  let go = held(); void loadMine('qq', true); search('夜航'); void checkAccounts(); await rest(); await signOut('qq'); await go();
  assert.deepEqual(connected(), ['netease']); assert.equal(remote.get().mine.qq, undefined); assert.equal(found('qq'), undefined);
  await signIn('qq'); go = held(); assert.deepEqual(await since(() => search('夜航')), ['qq album 夜航', 'qq track 夜航', 'netease album 夜航', 'netease track 夜航'], 'nothing of it was kept'); await go();
});
test('a window that was closed changes nothing, and trouble is said in one sentence', async () => {
  await signOut('qq'); said.length = 0; search('晚风'); await rest(); const was = remote.get().sides; closed = true; await signIn('qq'); closed = false; assert.equal(remote.get().sides, was); assert.equal(remote.get().signing, null); assert.deepEqual(said, []);
  trouble = Object.assign(new Error('连不上 QQ 音乐，看看网络'), { code: 'offline' }); await signIn('qq'); trouble = new Error('EACCES'); await signOut('netease'); trouble = null;
  assert.deepEqual(said, ['没能登录，连不上 QQ 音乐，看看网络', '没能退出，过一会儿再试']); assert.deepEqual(connected(), ['netease'], 'still signed in');
});
