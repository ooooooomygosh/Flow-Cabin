import { test } from 'node:test';
import assert from 'node:assert/strict';
import { on } from '../../src/lib/bus.ts';
import { webLibrary as shelf } from '../../src/bridge/web-library.ts';

const said: string[] = []; on('toast', (e) => said.push(e.text));
/** Silence of so many seconds, as it is dropped: by itself or with the folder it lies in. */
const wav = (path: string, sec: number): File => { const n = sec * 8000, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return Object.assign(new File([b], path.split('/').at(-1)!), { webkitRelativePath: path.includes('/') ? path : '' }); };
const drop = async (...files: File[]) => { const s = (await shelf.addDropped(files))!; return { titles: s.tracks.map((t) => t.title).sort(), albums: s.albums.map((a) => a.title), ids: Object.fromEntries(s.tracks.map((t) => [t.title, t.id])) }; };

test('a file that comes with its folder and by itself is one song, whichever comes first', async () => {
  const all = await drop(wav('夜车/01 雨.wav', 2), wav('夜车/02 雾.wav', 3)); assert.deepEqual([all.titles, all.albums], [['雨', '雾'], ['夜车']]);
  assert.deepEqual(await drop(wav('01 雨.wav', 2)), all); assert.equal(said.at(-1), '这些歌已经在架上了');
  assert.deepEqual((await drop(wav('01 雨.wav', 4))).titles, ['雨', '雨', '雾'], 'another song under the same name is another song');
  const one = await drop(wav('03 灯.wav', 5)); assert.equal(one.albums.length, 2);
  const now = await drop(wav('路/03 灯.wav', 5), wav('路/04 桥.wav', 6)); assert.equal(now.ids['灯'], one.ids['灯'], 'hearts and lists still know it'); assert.deepEqual(now.titles, ['桥', '灯', '雨', '雨', '雾'].sort()); assert.ok(now.albums.includes('路'));
  assert.deepEqual(await drop(wav('路/03 灯.wav', 5), wav('路/04 桥.wav', 6)), now); assert.equal(said.at(-1), '这些歌已经在架上了');
  assert.equal((await shelf.removeFolder('路')).tracks.length, 3);
});
