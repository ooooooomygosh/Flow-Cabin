import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { pictures } from '../../src/stage/pictures.ts';

const open = new Set<string>(), asked: string[] = []; let missing = '';
Object.assign(globalThis, { fetch: async (url: string) => { asked.push(url); return { ok: url !== missing, status: 404, blob: async () => url }; }, createImageBitmap: async (url: string) => { open.add(url); return { url, close: () => open.delete(url) }; } });
const settle = () => new Promise((r) => setImmediate(r));

test('the pictures used last stay, the others give their memory back', async () => {
  const pic = pictures(2); assert.equal(pic(undefined), null); assert.equal(pic('a'), null); assert.equal(pic('a'), null); await settle(); assert.ok(pic('a')); assert.deepEqual(asked, ['a']);
  pic('b'); await settle(); pic('a'); pic('c'); await settle(); assert.deepEqual([...open].sort(), ['a', 'c']); assert.ok(pic('a')); assert.ok(pic('c'));
  assert.equal(pic('b'), null); await settle(); assert.ok(pic('b')); assert.equal(open.size, 2);
});
test('a picture that is missing is asked for again after a while, not with every frame', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] }); t.after(() => mock.timers.reset()); const pic = pictures(2); missing = 'x'; asked.length = 0;
  for (let i = 0; i < 20; i++) { pic('x'); await settle(); } assert.equal(asked.length, 1); mock.timers.tick(3000); missing = ''; pic('x'); await settle(); assert.ok(pic('x')); assert.equal(asked.length, 2);
});
