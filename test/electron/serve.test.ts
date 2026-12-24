import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileSource, mimeOf, parseRange, safeJoin, sourceResponse } from '../../electron/shell/serve.ts';
import { allowedImage, createImageCache, imageSize, imageType } from '../../electron/shell/images.ts';
import { createHandler, CSP } from '../../electron/shell/protocol.ts';
import type { Library } from '../../electron/library/index.ts';

const temp = (t: { after(f: () => void): void }) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const get = (url: string, headers: Record<string, string> = {}, method = 'GET') => new Request(url, { method, headers });

test('ranges', () => {
  assert.equal(parseRange(null, 100), null);
  assert.deepEqual(parseRange('bytes=0-', 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange('bytes=10-19', 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange('bytes=90-500', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-500', 100), { start: 0, end: 99 });
  assert.equal(parseRange('bytes=100-', 100), 'bad'); assert.equal(parseRange('bytes=-0', 100), 'bad'); assert.equal(parseRange('bytes=0-', 0), 'bad');
  for (const odd of ['bytes=-', 'items=0-1', 'bytes=5-2', 'bytes=0-1,4-5', 'nonsense']) assert.equal(parseRange(odd, 100), null, odd);
});

test('a path never leaves its folder', () => {
  const root = path.resolve('/srv/dist');
  assert.equal(safeJoin(root, '/index.html'), path.join(root, 'index.html'));
  assert.equal(safeJoin(root, '/music/a%20b/01.opus'), path.join(root, 'music/a b/01.opus'));
  assert.equal(safeJoin(root, '//assets//a.js'), path.join(root, 'assets/a.js'));
  for (const bad of ['/../x', '/%2e%2e/x', '/a/../../x', '/..%2fx', '/..%5cx', '/a\\..\\x', '/%00', '/C:/Windows', '/%E0%A4%A', '/./x']) assert.equal(safeJoin(root, bad), null, bad);
});

test('a file is answered whole, in part, and by its head', async (t) => {
  const file = path.join(temp(t), 'a.flac'), data = Buffer.from(Array.from({ length: 700_000 }, (_, i) => i % 251)); fs.writeFileSync(file, data);
  const src = (await fileSource(file))!; assert.equal(src.type, 'audio/flac');
  const all = sourceResponse(src, get('http://x/')); assert.equal(all.status, 200); assert.deepEqual(Buffer.from(await all.arrayBuffer()), data);
  const part = sourceResponse(src, get('http://x/', { range: 'bytes=300000-600000' }));
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 300000-600000/700000'); assert.equal(part.headers.get('content-length'), '300001');
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), data.subarray(300000, 600001));
  const head = sourceResponse(src, get('http://x/', {}, 'HEAD')); assert.equal(head.headers.get('content-length'), '700000'); assert.equal(head.body, null);
  const past = sourceResponse(src, get('http://x/', { range: 'bytes=700000-' })); assert.equal(past.status, 416); assert.equal(past.headers.get('content-range'), 'bytes */700000');
  const cut = sourceResponse(src, get('http://x/')).body!.getReader(); await cut.read(); await cut.cancel(); // seeking drops a stream half way
  assert.equal(await fileSource(path.join(path.dirname(file), 'none.mp3')), null); assert.equal(mimeOf('a.OPUS'), 'audio/ogg');
});

test('cabin:// serves the page, songs and covers, and nothing else', async (t) => {
  const dist = temp(t); fs.mkdirSync(path.join(dist, 'music')); fs.writeFileSync(path.join(dist, 'index.html'), '<p>hi'); fs.writeFileSync(path.join(dist, 'music', 'a.opus'), 'OggS1234'); fs.writeFileSync(path.join(dist, '..', 'secret.txt'), 'x'); t.after(() => fs.rmSync(path.join(dist, '..', 'secret.txt')));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), logged: string[] = [];
  const library = { media: async (id: string) => (id === 'abc' ? fileSource(path.join(dist, 'music', 'a.opus')) : null), art: async (h: string) => (h === 'pic' ? png : h === 'text' ? Buffer.from('not a picture') : null) } as unknown as Library;
  const images = createImageCache({ dir: path.join(dist, 'covers'), fetch: async () => new Response(new Uint8Array(png)) });
  const handle = createHandler({ dist, library: () => library, images, stream: async () => new Response('s', { headers: { 'Content-Type': 'audio/mpeg' } }), log: (m) => logged.push(m) });
  const status = async (u: string, method = 'GET') => (await handle(get(u, {}, method))).status;
  const page = await handle(get('cabin://app/')); assert.equal(await page.text(), '<p>hi'); assert.equal(page.headers.get('content-security-policy'), CSP); assert.match(page.headers.get('content-type')!, /text\/html/);
  assert.equal((await handle(get('cabin://app/music/a.opus', { range: 'bytes=0-3' }))).status, 206);
  assert.equal(await status('cabin://app/%2e%2e%2fsecret.txt'), 404); assert.equal(await status('cabin://app/nothing.js'), 404); assert.equal(await status('cabin://app/', 'POST'), 405); assert.equal(await status('cabin://elsewhere/x'), 404);
  assert.equal(await status('cabin://media/abc'), 200); assert.equal(await status('cabin://media/zzz'), 404); assert.equal(await status('cabin://art/pic'), 200); assert.equal(await status('cabin://art/text'), 404);
  const cover = await handle(get(`cabin://img/?u=${encodeURIComponent('https://y.gtimg.cn/a.jpg')}`)); assert.equal(cover.headers.get('access-control-allow-origin'), '*'); assert.equal(cover.headers.get('content-type'), 'image/png');
  assert.equal(await status(`cabin://img/?u=${encodeURIComponent('https://evil.example/a.jpg')}`), 403); assert.equal(await status('cabin://img/'), 403);
  assert.equal((await handle(get('cabin://stream/x'))).headers.get('access-control-allow-origin'), '*'); assert.deepEqual(logged, []);
  assert.doesNotMatch(CSP, /unsafe-eval'(?<!wasm-unsafe-eval')|script-src[^;]*unsafe-inline|\*/);
});

test('only known picture hosts, always over https', () => {
  assert.equal(allowedImage('http://p1.music.126.net/a.jpg'), 'https://p1.music.126.net/a.jpg'); assert.equal(allowedImage('//y.gtimg.cn/a.jpg'), 'https://y.gtimg.cn/a.jpg');
  for (const bad of [null, '', 'x', 'https://y.gtimg.cn.evil.com/a', 'https://evil.com/y.gtimg.cn', 'https://u:p@y.gtimg.cn/a', 'https://y.gtimg.cn:8443/a', 'file:///etc/passwd', 'data:image/png;base64,x', `https://y.gtimg.cn/${'a'.repeat(3000)}`]) assert.equal(allowedImage(bad), null, String(bad));
});

test('pictures are known by their bytes', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0x04, 0xb0, 0x06, 0x40, 3, 0, 0, 0, 0]);
  assert.equal(imageType(jpeg), 'image/jpeg'); assert.deepEqual(imageSize(jpeg), { width: 1600, height: 1200 }); assert.equal(imageType(Buffer.from('<html>')), null); assert.equal(imageSize(jpeg.subarray(0, 9)), null);
});

test('covers are fetched once, kept, and dropped oldest first', async (t) => {
  const dir = temp(t); let asked = 0, now = 1000, answer = () => new Response(new Uint8Array(jpg));
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(996)]), url = (n: number) => `https://y.gtimg.cn/${n}.jpg`;
  const cache = createImageCache({ dir, limit: 3000, now: () => now, fetch: async () => { asked++; return answer(); } });
  await Promise.all([cache.get(url(1)), cache.get(url(1)), cache.get(url(1))]); assert.equal(asked, 1, 'one request for the same picture');
  await cache.get(url(1)); assert.equal(asked, 1);
  now = 2000; await cache.get(url(2)); now = 3000; await cache.get(url(3)); now = 4000; await cache.get(url(1)); now = 5000; await cache.get(url(4));
  assert.ok(fs.readdirSync(dir).length <= 2, 'under the limit again'); const before = asked; await cache.get(url(4)); assert.equal(asked, before, 'the newest stayed');
  answer = () => new Response('<html>', { headers: { 'Content-Type': 'image/jpeg' } });
  await assert.rejects(cache.get(url(9)), { status: 502 }); const n = asked; await assert.rejects(cache.get(url(9)), { status: 502 }); assert.equal(asked, n, 'a failure is not repeated at once');
  now += 31_000; answer = () => new Response(new Uint8Array(jpg)); assert.equal((await cache.get(url(9))).type, 'image/jpeg');
  const again = createImageCache({ dir, fetch: async () => { throw new Error('offline'); } }); assert.equal((await again.get(url(9))).data.length, 1000, 'still there after a restart');
});
