import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { MusicError, fail } from '../../electron/music/errors.ts';
import type { Provider, Upstream } from '../../electron/music/provider.ts';
import { createStream, streamUrl } from '../../electron/music/stream.ts';
import type { Track } from '../../src/shared/types.ts';

const SONG = Buffer.from(Array.from({ length: 200_000 }, (_, i) => (i * 7 + (i >> 8)) & 255));
const URL1 = streamUrl('qq', '001aaaaaaaaaa1', 'high', { media: '003mediamedia1' });

/** Serves bytes the way the real hosts do. */
function serve(req: IncomingMessage, res: ServerResponse, { type = 'audio/mpeg', cut = Infinity, data = SONG } = {}) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? ''); let from = 0, to = data.length - 1;
  if (m) { if (m[1]) { from = Number(m[1]); if (m[2]) to = Math.min(to, Number(m[2])); } else from = data.length - Number(m[2]); }
  if (from >= data.length) { res.writeHead(416, { 'content-range': `bytes */${data.length}` }).end(); return; }
  res.writeHead(m ? 206 : 200, { 'content-type': type, 'content-length': to - from + 1, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${from}-${to}/${data.length}` } : {}) });
  const body = data.subarray(from, to + 1);
  if (body.length <= cut) res.end(body); else res.write(body.subarray(0, cut), () => setTimeout(() => res.destroy(), 20));
}
const plain = (req: IncomingMessage, res: ServerResponse) => serve(req, res);
async function setup(t: TestContext, handler: (req: IncomingMessage, res: ServerResponse, n: number) => void, more: { links?: (base: string, n: number) => Partial<Upstream>; stall?: number; now?: () => number } = {}) {
  const hits: IncomingMessage[] = []; let asked = 0;
  const server = createServer((req, res) => { hits.push(req); handler(req, res, hits.length); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const provider = { stream: async () => ({ urls: [`${base}/a.mp3?link=${++asked}`], quality: '高品质', expires: Infinity, ...more.links?.(base, asked) }) } as unknown as Provider;
  const stream = createStream({ fetch: (u, i) => fetch(u, i), providers: { qq: provider, netease: provider }, allowed: (u) => u.startsWith(`${base}/`), stall: more.stall, now: more.now });
  const get = (range?: string, init: RequestInit = {}, url = URL1) => stream.handle(new Request(url, { ...init, headers: range ? { range } : {} }));
  return { stream, get, hits, asked: () => asked, base };
}
const bytes = async (r: Response) => Buffer.from(await r.arrayBuffer());

test('a whole song and a part of it', async (t) => {
  const { get, hits, asked } = await setup(t, plain);
  const all = await get(); assert.equal(all.status, 200); assert.ok((await bytes(all)).equals(SONG)); assert.equal(all.headers.get('content-length'), '200000'); assert.equal(all.headers.get('content-type'), 'audio/mpeg');
  for (const h of ['access-control-allow-origin', 'accept-ranges', 'cache-control']) assert.ok(all.headers.get(h), h); assert.equal(all.headers.get('access-control-allow-origin'), '*'); assert.match(all.headers.get('access-control-expose-headers') ?? '', /Content-Range/);
  const part = await get('bytes=1000-1999'); assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), 'bytes 1000-1999/200000'); assert.ok((await bytes(part)).equals(SONG.subarray(1000, 2000)));
  assert.ok((await bytes(await get('bytes=199000-'))).equals(SONG.subarray(199000))); assert.ok((await bytes(await get('bytes=-10'))).equals(SONG.subarray(-10)));
  assert.equal(asked(), 1, 'one link serves every request'); assert.equal(hits[1].headers.range, 'bytes=1000-1999'); assert.equal(hits[1].headers.referer, 'https://y.qq.com/'); assert.match(String(hits[1].headers['accept-encoding']), /^identity/);
});
test('ranges that make no sense', async (t) => {
  const { get, hits } = await setup(t, plain);
  for (const bad of ['bytes=a-b', 'bytes=0-1,5-6', 'lines=1-2', 'bytes=-']) assert.equal((await get(bad)).status, 416, bad); assert.equal(hits.length, 0);
  const past = await get('bytes=999999-'); assert.equal(past.status, 416); assert.equal(past.headers.get('content-range'), 'bytes */200000');
});
test('HEAD and preflight', async (t) => {
  const { get } = await setup(t, plain); const head = await get(undefined, { method: 'HEAD' }); assert.equal(head.status, 200); assert.equal(head.headers.get('content-length'), '200000'); assert.equal((await bytes(head)).length, 0);
  const pre = await get(undefined, { method: 'OPTIONS' }); assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-headers'), 'Range'); assert.equal((await get(undefined, { method: 'POST' })).status, 405);
});
test('a used-up link is renewed once', async (t) => {
  const { get, asked } = await setup(t, (req, res) => (req.url?.includes('link=1') ? res.writeHead(403).end() : serve(req, res)));
  const [a, b] = await Promise.all([get('bytes=0-99'), get('bytes=100-199')]); assert.equal(a.status, 206); assert.ok((await bytes(b)).equals(SONG.subarray(100, 200))); assert.equal(asked(), 2, 'both requests share the new link');
});
test('a link that never works gives up', async (t) => {
  const { get, asked, hits } = await setup(t, (_req, res) => res.writeHead(403).end()); const r = await get('bytes=0-');
  assert.equal(r.status, 503); assert.equal(r.headers.get('x-cabin-error'), 'busy'); assert.equal(await r.text(), 'QQ 音乐有点忙，过一会儿再试'); assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal(asked(), 2); assert.equal(hits.length, 2);
});
test('the next server is tried, foreign ones and redirects are not', async (t) => {
  const { get, hits } = await setup(t, (req, res) => (req.url === '/one.mp3' ? res.writeHead(302, { location: 'http://127.0.0.1:1/x.mp3' }).end() : req.url === '/two.mp3' ? res.writeHead(200, { 'content-type': 'text/html' }).end('<html>') : serve(req, res)), { links: (b) => ({ urls: ['http://evil.test/a.mp3', `${b}/one.mp3`, `${b}/two.mp3`, `${b}/three.flac`] }) });
  const r = await get('bytes=0-9'); assert.equal(r.status, 206); assert.equal((await bytes(r)).length, 10); assert.deepEqual(hits.map((h) => h.url), ['/one.mp3', '/two.mp3', '/three.flac']);
  const only = await setup(t, plain, { links: () => ({ urls: ['http://evil.test/a.mp3'] }) }); assert.equal((await only.get()).status, 500); assert.equal(only.hits.length, 0);
});
test('a broken connection is carried on from the same byte', async (t) => {
  const { get, hits } = await setup(t, (req, res, n) => serve(req, res, n < 3 ? { cut: 70_000 } : {}));
  const r = await get('bytes=1000-'); assert.ok((await bytes(r)).equals(SONG.subarray(1000))); assert.equal(hits.length, 3); assert.equal(hits[1].headers.range, 'bytes=71000-199999'); assert.equal(hits[2].headers.range, 'bytes=141000-199999');
});
test('a silent connection is replaced', async (t) => {
  const { get } = await setup(t, (req, res, n) => { if (n > 1) return serve(req, res); res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': SONG.length }); res.write(SONG.subarray(0, 5000)); }, { stall: 60 });
  assert.ok((await bytes(await get())).equals(SONG));
});
test('another file never continues a song', async (t) => {
  const { get } = await setup(t, (req, res, n) => (n === 1 ? serve(req, res, { cut: 50_000 }) : serve(req, res, { data: SONG.subarray(0, 150_000) }))); await assert.rejects(bytes(await get('bytes=0-')));
});
test('leaving stops the download', async (t) => {
  let closed!: () => void; const gone = new Promise<void>((r) => { closed = r; });
  const { get } = await setup(t, (_req, res) => { res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': 1e9 }); const timer = setInterval(() => res.write(Buffer.alloc(65536)), 2); res.on('close', () => { clearInterval(timer); closed(); }); });
  const reader = (await get()).body!.getReader(); await reader.read(); await reader.cancel(); await gone;
});
test('an old link is replaced before it is used', async (t) => {
  let now = 0; const { get, asked } = await setup(t, plain, { now: () => now, links: () => ({ expires: 100_000 }) }); await bytes(await get()); now = 60_000; await bytes(await get()); assert.equal(asked(), 1); now = 80_000; await bytes(await get()); assert.equal(asked(), 2);
});
test('resolve hands out an address, never the real one', async (t) => {
  const { stream, base, asked, get } = await setup(t, plain, { links: () => ({ trial: { from: 84.3, to: 142.8 }, gain: -6 }) }); const track: Track = { id: 'qq:001aaaaaaaaaa1', source: 'qq', title: '纸船', artists: [], ref: { media: '003mediamedia1' } };
  const p = await stream.resolve(track, 'qq', '001aaaaaaaaaa1', 'high'); assert.deepEqual(p, { url: `${URL1}&piece=84.3-142.8`, quality: '高品质', trialSeconds: 59, trialFrom: 84.3, gain: -6 }); assert.ok(!JSON.stringify(p).includes(base)); await bytes(await get()); assert.equal(asked(), 1, 'playing uses the link resolve already fetched');
  stream.forget('qq'); await bytes(await get()); assert.equal(asked(), 2);
});
test('a membership bought meanwhile gives the whole song at an address of its own', async (t) => {
  let member = false; const { stream, asked } = await setup(t, plain, { links: () => (member ? {} : { trial: { from: 60, to: 90 } }) }), track: Track = { id: 'qq:001aaaaaaaaaa1', source: 'qq', title: '纸船', artists: [], ref: { media: '003mediamedia1' } };
  const ask = () => stream.resolve(track, 'qq', '001aaaaaaaaaa1', 'high'), piece = await ask(); assert.equal(piece.trialSeconds, 30); assert.equal(asked(), 1);
  member = true; const whole = await ask(); assert.equal(whole.trialSeconds, undefined); assert.equal(whole.url, URL1); assert.notEqual(whole.url, piece.url); assert.equal(asked(), 2);
  await ask(); assert.equal(asked(), 2, 'a whole song is not asked for twice');
});
test('every failure has its status and its words', async () => {
  const say = async (error: Error) => { const p = { stream: async () => { throw error; } } as unknown as Provider, r = await createStream({ fetch, providers: { qq: p, netease: p } }).handle(new Request(URL1)); return [r.status, r.headers.get('x-cabin-error'), await r.text()]; };
  assert.deepEqual(await say(fail.vip()), [403, 'vip', '这首歌需要会员']); assert.deepEqual(await say(fail.signIn('qq')), [401, 'login', '登录 QQ 音乐后才能放这首']); assert.deepEqual(await say(fail.region()), [451, 'region', '这首歌在你所在的地区放不了']); assert.deepEqual(await say(new Error('secret')), [500, 'unknown', '没能放出来，换一首试试']); assert.ok(fail.gone() instanceof MusicError);
});
