import test from 'node:test';
import assert from 'node:assert/strict';
import type { Album, Track } from '../../src/shared/types.ts';

// The shell as the store sees it: a disk that can be full, a service that can be down, and a note of everything it was asked.
const old = { albums: [{ id: 'netease:album:9', source: 'netease', title: '纸船', artists: ['南屏'], at: 5 }], tracks: [{ id: 'qq:1', source: 'qq', title: '折', artists: ['南屏'], at: 5, playable: false, ref: { song: 97001, why: 'region' } }], playlists: [] };
const saves: string[] = [], asked: string[] = []; let full = true, answer: () => Album = () => { throw Object.assign(new Error('连不上网易云音乐，看看网络'), { code: 'offline' }); };
const track = (n: number, playable?: false): Track => ({ id: `netease:${n}`, source: 'netease', title: `${n}`, artists: ['南屏'], no: n, playable, ...(playable === false && { ref: { why: 'region' } }) });
Object.assign(globalThis, { addEventListener() {}, window: { cabin: {
  store: { load: async () => ({ 'v3-import': old }), save: async (key: string, v: unknown) => { saves.push(`${key}${v === null ? ' cleared' : ''}`); if (full) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); } },
  library: { get: async () => ({ folders: [], tracks: [], albums: [], scanning: false }) },
  music: { sources: ['qq', 'netease'], album: async (id: string) => { asked.push(id); return answer(); } },
} } });
const { boot, flushAll } = await import('../../src/lib/persist.ts'), { codeOf, initLibrary, library, loadAlbum, look } = await import('../../src/library/store.ts');
const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); };

test('the library of version 3 is cleared away only once the new one is on disk', async () => {
  await boot(); await initLibrary(); assert.equal(library.get().shelf[0].title, '纸船'); assert.deepEqual(saves, ['library']); assert.ok(!look.get().v3, 'a full disk: the next start merges again');
  full = false; saves.length = 0; await initLibrary(); await until(() => saves.includes('v3-import cleared')); assert.equal(saves[0], 'library'); assert.equal(saves.at(-1), 'v3-import cleared'); assert.ok(look.get().v3);
  assert.equal(library.get().shelf.length, 1, 'merged twice, there once'); assert.equal(library.get().hearts[0].playable, undefined); assert.deepEqual(library.get().hearts[0].ref, { song: 97001 }); flushAll();
});
test('a record of ours that is not on disk is gone, and no service is asked about it', async () => {
  await assert.rejects(loadAlbum('local:0123456789abcdef'), (e) => codeOf(e) === 'gone'); assert.deepEqual(asked, []);
});
test('an album with refused songs is asked for again when it is opened, a whole one is not', async () => {
  const id = 'netease:album:9', album = (t: Track[]): Album => ({ id, source: 'netease', title: '纸船', artists: ['南屏'], tracks: t });
  await assert.rejects(loadAlbum(id)); answer = () => album([track(1), track(2, false)]); assert.equal((await loadAlbum(id)).tracks?.[1].playable, false);
  answer = () => { throw new Error('offline'); }; assert.equal((await loadAlbum(id)).tracks?.length, 2, 'without an answer it stays as it was');
  answer = () => album([track(1), track(2)]); assert.equal((await loadAlbum(id)).tracks?.[1].playable, undefined); assert.equal(asked.length, 4); await loadAlbum(id); assert.equal(asked.length, 4);
});
