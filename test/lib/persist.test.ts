import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

// A disk that can be full. The page asks for it through window.cabin, so it has to be there before persist.ts loads.
const disk: Record<string, unknown> = {}; let trouble: (Error & { code?: string }) | null = null, asked = 0;
Object.assign(globalThis, { addEventListener() {}, window: { cabin: { store: { load: async () => structuredClone(disk), save: async (key: string, value: unknown) => { asked++; if (trouble) throw trouble; disk[key] = structuredClone(value); } } } } }); // the bridge listens to the shell
const { boot, flushAll, isFirstStart, persist, saved } = await import('../../src/lib/persist.ts'), { createStore } = await import('../../src/lib/store.ts'), { on } = await import('../../src/lib/bus.ts');
const said: string[] = []; on('toast', (e) => said.push(e.text));
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
const full = () => Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
const fresh = (key: string) => { const s = createStore({ n: 0 }); persist(s, key, (v) => v); return s; };
const start = () => { mock.timers.enable({ apis: ['setTimeout'] }); trouble = null; asked = 0; said.length = 0; };

test('a change is written once, a little later', async (t) => {
  t.after(() => mock.timers.reset()); start(); const s = fresh('a');
  s.set({ n: 1 }); s.set({ n: 2 }); mock.timers.tick(399); assert.equal(asked, 0); mock.timers.tick(1); await settle();
  assert.equal(asked, 1); assert.deepEqual(disk.a, { n: 2 }); flushAll(); assert.equal(asked, 1); assert.deepEqual(said, []);
});
test('a full disk is said once, and the change is tried again until it is kept', async (t) => {
  t.after(() => mock.timers.reset()); start(); const s = fresh('b'); trouble = full();
  s.set({ n: 1 }); mock.timers.tick(400); await settle(); assert.equal(asked, 1); assert.deepEqual(said, ['磁盘满了，刚才的改动还没存下来']);
  mock.timers.tick(10_000); await settle(); assert.equal(asked, 2); assert.equal(said.length, 1);
  trouble = null; mock.timers.tick(10_000); await settle(); assert.equal(asked, 3); assert.deepEqual(disk.b, { n: 1 });
  mock.timers.tick(60_000); await settle(); assert.equal(asked, 3);
  trouble = full(); s.set({ n: 2 }); mock.timers.tick(400); await settle(); assert.equal(said.length, 2, 'new trouble after a good save is news again');
  trouble = null; flushAll(); await settle(); assert.deepEqual(disk.b, { n: 2 }, 'and leaving tries once more');
});
test('one document that is saved does not hide that another one is not', async (t) => {
  t.after(() => mock.timers.reset()); start(); const big = fresh('big'), small = fresh('small'); trouble = full();
  big.set({ n: 1 }); mock.timers.tick(400); await settle(); trouble = null; small.set({ n: 1 }); mock.timers.tick(400); await settle(); trouble = full();
  mock.timers.tick(10_000); await settle(); assert.equal(said.length, 1); trouble = null; flushAll(); await settle(); assert.deepEqual(disk.big, { n: 1 });
});
test('a newer value on its way is not overtaken by the one that failed', async (t) => {
  t.after(() => mock.timers.reset()); start(); const s = fresh('c'); trouble = Object.assign(new Error('EIO'), { code: 'EIO' });
  s.set({ n: 1 }); mock.timers.tick(400); trouble = null; s.set({ n: 2 }); flushAll(); await settle();
  assert.deepEqual(disk.c, { n: 2 }); assert.equal(asked, 2); mock.timers.tick(10_000); await settle(); assert.equal(asked, 2); assert.deepEqual(said, [], 'nothing was lost');
});
test('other trouble is not blamed on the disk', async (t) => {
  t.after(() => mock.timers.reset()); start(); const s = fresh('d'); trouble = Object.assign(new Error('EACCES'), { code: 'EACCES' });
  s.set({ n: 1 }); mock.timers.tick(400); await settle(); assert.deepEqual(said, ['刚才的改动没存下来，过一会儿再试']); trouble = null; flushAll(); await settle(); assert.deepEqual(disk.d, { n: 1 });
});
test('the first start is told apart from the ones after it', async () => {
  for (const k of Object.keys(disk)) delete disk[k]; await boot(); assert.equal(isFirstStart(), true);
  disk.player = { volume: .5 }; await boot(); assert.equal(isFirstStart(), false);
});
test('a document that makes no sense costs its own store, not the start, and is put away before it is written over', async (t) => {
  t.after(() => mock.timers.reset()); start(); const was = { n: 'x', words: ['写了一晚上'] }; disk.odd = was; await boot(); const s = createStore({ n: 0 }), loud = mock.method(console, 'error', () => {});
  persist(s, 'odd', (v) => v, () => { throw new TypeError('x is not iterable'); }); loud.mock.restore(); assert.deepEqual(s.get(), { n: 0 });
  s.set({ n: 1 }); mock.timers.tick(400); await settle(); assert.deepEqual(disk.odd, { n: 1 }); assert.deepEqual(disk['odd-odd'], was);
});
test('a song with one field of the wrong kind stays, without that field', async () => {
  const song = { id: 'qq:1', source: 'qq', title: '歌', artists: ['某人'], cover: 7, album: ['x'], duration: null, no: 3, ref: { mid: 'a' }, credit: { text: {}, url: 'https://a.b' } }, right = { id: 'qq:1', source: 'qq', title: '歌', artists: ['某人'], no: 3, ref: { mid: 'a' } };
  Object.assign(disk, { library: { playlists: [{ id: 'own:1', title: '单', tracks: [song, null] }], hearts: [song] }, plan: { items: [{ id: 'a', title: '写', cover: 7 }] } }); await boot();
  assert.deepEqual(saved('library'), { playlists: [{ id: 'own:1', title: '单', tracks: [right, null] }], hearts: [right] }); assert.deepEqual(saved('plan'), { items: [{ id: 'a', title: '写', cover: 7 }] }, 'only songs and records are looked at');
});
