import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keep, type Kept } from '../../src/album/keep.ts';
import { packed, putIn } from '../../src/settings/photos.ts';

const webp = (n: number, fill = 200) => { const u = new Uint8Array(n).fill(fill); u.set([...'RIFF'].map((c) => c.charCodeAt(0))); u.set([...'WEBP'].map((c) => c.charCodeAt(0)), 8); return new Blob([u], { type: 'image/webp' }); };
const empty = async () => { for (const v of await keep.all()) await keep.del((v as Kept).id); };

test('photos go into the file and come back the same', async () => {
  await empty(); await keep.put({ id: 'a1', at: 1000, room: 'desk', text: '第一场雪', song: { title: '夜车', artist: '甲' }, pic: webp(100_001) }); await keep.put({ id: 'b2', at: 2000, room: 'roof', text: '', pic: webp(70_000, 7) });
  const { photos, left } = await packed(), file = JSON.parse(JSON.stringify(photos)) as unknown; assert.equal(left, 0); assert.deepEqual(photos.map((p) => p.id), ['b2', 'a1']);
  const was = Buffer.from(await webp(100_001).arrayBuffer()); await empty(); assert.equal(await putIn(file), 0);
  const back = (await keep.all() as Kept[]).find((k) => k.id === 'a1')!; assert.equal(back.text, '第一场雪'); assert.deepEqual(back.song, { title: '夜车', artist: '甲' }); assert.equal(back.pic.type, 'image/webp'); assert.ok(was.equals(Buffer.from(await back.pic.arrayBuffer())));
});

test('nothing in the album is taken out or written over', async () => {
  await empty(); await keep.put({ id: 'a1', at: 1000, room: 'desk', text: '旧', pic: webp(500) }); const { photos } = await packed();
  await keep.put({ id: 'a1', at: 1000, room: 'desk', text: '后来写的', pic: webp(500) }); await keep.put({ id: 'c3', at: 3000, room: 'rest', text: '', pic: webp(500) });
  assert.equal(await putIn(photos), 0); const now = await keep.all() as Kept[]; assert.deepEqual(now.map((k) => k.id).sort(), ['a1', 'c3']); assert.equal(now.find((k) => k.id === 'a1')!.text, '后来写的');
});

test('a file without photos, or with something else in their place', async () => {
  await empty(); for (const v of [undefined, null, 5, 'x', {}, []]) assert.equal(await putIn(v), 0);
  const good = { id: 'ok', at: 5, room: 'desk', text: '' }, pic = Buffer.from(await webp(300).arrayBuffer()).toString('base64');
  assert.equal(await putIn([null, 7, { ...good, id: '' }, { ...good, at: 'x' }, { ...good, id: 'y'.repeat(41), pic }]), 0);
  assert.equal(await putIn([{ ...good, id: 'p1' }, { ...good, id: 'p2', pic: '<svg onload="x">' }, { ...good, id: 'p3', pic: btoa('<svg xmlns="x"/>') }, { ...good, id: 'p4', pic: 'A'.repeat(4_000_004) }, { ...good, pic }, { ...good, pic }]), 4);
  assert.deepEqual((await keep.all() as Kept[]).map((k) => k.id), ['ok']);
});

test('when they do not all fit the newest go first, and the number of the others is told', async () => {
  await empty(); for (let i = 1; i <= 5; i++) await keep.put({ id: `n${i}`, at: i, room: 'desk', text: '', pic: webp(3000) });
  const { photos, left } = await packed(9000); assert.deepEqual(photos.map((p) => p.id), ['n5', 'n4']); assert.equal(left, 3); await empty();
});
