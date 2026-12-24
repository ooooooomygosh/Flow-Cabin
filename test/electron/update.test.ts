import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import type { UpdateState } from '../../src/shared/types.ts';
import { compareVersions, latestRelease, macZip, notesFromFeed, parseUpdateInfo, winSetup } from '../../electron/update/release.ts';
import { download } from '../../electron/update/download.ts';
import { createMac, type Run } from '../../electron/update/mac.ts';
import { createUpdater } from '../../electron/update/index.ts';

const temp = (t: { after(f: () => void): void }) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-'))); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const sha = (b: Buffer | string) => crypto.createHash('sha512').update(b).digest('base64'), mac = { skip: process.platform !== 'darwin' };
const yml = (v: string, files: Record<string, Buffer | string>) => `version: ${v}\nfiles:\n${Object.entries(files).map(([n, b]) => `  - url: ${n}\n    sha512: ${sha(b)}\n    size: ${b.length}\n    blockMapSize: 9\n`).join('')}path: x\nsha512: y\nreleaseDate: '2026-12-23T00:00:00.000Z'\n`;

test('versions', () => {
  assert.ok(compareVersions('4.0.1', '4.0.0') > 0); assert.ok(compareVersions('4.0.0', '3.99.99') > 0); assert.ok(compareVersions('v4.10.0', '4.9.0') > 0); assert.ok(compareVersions('4.0.0', '4.0.0-beta.2') > 0); assert.equal(compareVersions('4.0.0', '4.0.0'), 0); assert.equal(compareVersions('x', '4.0.0'), 0);
  assert.equal(macZip('4.0.0', 'arm64'), 'FlowCabin-4.0.0-mac-arm64.zip'); assert.equal(macZip('4.0.0', 'x64'), 'FlowCabin-4.0.0-mac-x64.zip'); assert.equal(winSetup('4.0.0'), 'FlowCabin-4.0.0-x64-setup.exe');
});
test('update files and release notes are read', () => {
  const info = parseUpdateInfo(yml('4.1.0', { 'a.zip': 'aa', 'b.zip': 'bbb' })); assert.equal(info.version, '4.1.0'); assert.deepEqual(info.files, [{ url: 'a.zip', sha512: sha('aa'), size: 2 }, { url: 'b.zip', sha512: sha('bbb'), size: 3 }]);
  const feed = `<feed><entry><link rel="alternate" href="https://github.com/o/r/releases/tag/v4.0.0"/><content type="html">old</content></entry><entry><link rel="alternate" href="https://github.com/o/r/releases/tag/v4.1.0"/><content type="html">&lt;table&gt;&lt;tr&gt;&lt;td&gt;下载&lt;/td&gt;&lt;/tr&gt;&lt;/table&gt;&lt;p&gt;整个重做&lt;/p&gt;&lt;ul&gt;&lt;li&gt;歌词 &amp;amp; 封面&lt;/li&gt;&lt;li&gt;小窗&lt;/li&gt;&lt;/ul&gt;</content></entry></feed>`;
  assert.equal(notesFromFeed(feed, 'v4.1.0'), '整个重做\n- 歌词 & 封面\n- 小窗'); assert.equal(notesFromFeed(feed, 'v9.9.9'), '');
});

/** GitHub, as far as the updater sees it. */
function github(version: string, files: Record<string, Buffer>, feed = 'latest-mac.yml') {
  const seen: string[] = []; const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    seen.push(url); const range = Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get('range') ?? '')?.[1] ?? 0), name = decodeURIComponent(url.split('/').at(-1)!);
    if (url.endsWith('/releases/latest')) return Response.json({ tag_name: `v${version}` }); if (url.endsWith(`/v${version}/${feed}`)) return new Response(yml(version, files)); if (url.endsWith('.atom')) return new Response('', { status: 500 });
    const b = files[name]; if (!b) return new Response('', { status: 404 }); return new Response(new Uint8Array(b.subarray(range)), range ? { status: 206, headers: { 'Content-Range': `bytes ${range}-${b.length - 1}/${b.length}` } } : {});
  }; return { fetch, seen };
}
test('the newest release is found with its file', async () => {
  const zip = Buffer.from('zip'), g = github('4.1.0', { 'FlowCabin-4.1.0-mac-arm64.zip': zip }), r = await latestRelease(g.fetch, 'latest-mac.yml', (v) => macZip(v, 'arm64'));
  assert.deepEqual([r.version, r.tag, r.file.sha512, r.notes], ['4.1.0', 'v4.1.0', sha(zip), '']); assert.ok(r.url.startsWith('https://github.com/ooooooomygosh/Flow-Cabin/releases/download/v4.1.0/')); await assert.rejects(latestRelease(g.fetch, 'latest-mac.yml', (v) => macZip(v, 'x64')), { status: 404 });
});

const data = crypto.randomBytes(300_000);
/** Sends the bytes in pieces and does what the test wants after some of them. */
const body = (b: Buffer, o: { stop?: number; how?: 'end' | 'stall' | 'error' } = {}) => { let at = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (at >= (o.stop ?? Infinity)) { if (o.how === 'error') c.error(new Error('ECONNRESET')); else if (o.how === 'end') c.close(); else return new Promise(() => {}); return undefined; } if (at >= b.length) { c.close(); return undefined; } c.enqueue(new Uint8Array(b.subarray(at, at + 10_000))); at += 10_000; return undefined; } }); };
const from = (init?: RequestInit) => Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get('range') ?? '')?.[1] ?? 0);
const part = (n: number, o?: Parameters<typeof body>[1]) => new Response(body(data.subarray(n), o), n ? { status: 206, headers: { 'Content-Range': `bytes ${n}-${data.length - 1}/${data.length}` } } : {});
test('a download goes on where the line broke, however often', async (t) => {
  const file = path.join(temp(t), 'a.zip'), asked: number[] = [], seen: number[] = [];
  await download({ url: 'x', file, sha512: sha(data), size: data.length, tries: 3, pause: async () => {}, stall: 60, onProgress: (n) => seen.push(n), fetch: async (_u, i) => { const n = from(i); asked.push(n); return asked.length < 7 ? part(n, { stop: 40_000, how: (['stall', 'error', 'end'] as const)[asked.length % 3] }) : part(n); } });
  assert.deepEqual(asked, [0, 40_000, 80_000, 120_000, 160_000, 200_000, 240_000]); assert.deepEqual(fs.readFileSync(file), data); assert.equal(seen.at(-1), data.length); assert.ok(!fs.existsSync(`${file}.part`));
});
test('a server that starts over is fine, silence and wrong bytes are not', async (t) => {
  const dir = temp(t), file = path.join(dir, 'a.zip'), base = { url: 'x', file, sha512: sha(data), size: data.length, tries: 3, pause: async () => {}, stall: 40 };
  fs.writeFileSync(`${file}.part`, data.subarray(0, 50_000)); await download({ ...base, fetch: async () => part(0) }); assert.deepEqual(fs.readFileSync(file), data);
  let n = 0; await assert.rejects(download({ ...base, file: `${file}2`, fetch: () => { n++; return new Promise(() => {}); } }), /接着下/); assert.equal(n, 3);
  n = 0; await assert.rejects(download({ ...base, file: `${file}3`, fetch: async () => { n++; return new Response('', { status: 404 }); } }), { status: 404 }); assert.equal(n, 1);
  await assert.rejects(download({ ...base, file: `${file}4`, sha512: sha('other'), fetch: async () => part(0) }), /下坏了/); assert.ok(!fs.existsSync(`${file}4`) && !fs.existsSync(`${file}4.part`));
  fs.writeFileSync(`${file}5.part`, data); await download({ ...base, file: `${file}5`, fetch: async () => { throw new Error('not needed'); } }); assert.deepEqual(fs.readFileSync(`${file}5`), data);
});

const ROOT = 'ab'.repeat(20);
function bundle(dir: string, version: string, id = 'com.albumcircle.desktop'): string {
  fs.mkdirSync(path.join(dir, 'Contents/MacOS'), { recursive: true }); fs.writeFileSync(path.join(dir, 'Contents/MacOS/Cabin'), `#!/bin/sh\n# ${version}\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'Contents/Info.plist'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>${version}</string><key>CFBundleIdentifier</key><string>${id}</string><key>CFBundleExecutable</key><string>Cabin</string></dict></plist>`); return dir;
}
/** Everything real except the signature, which only the release machine can make. */
const runner = (root = ROOT): Run => (file, args) => (file.endsWith('codesign') ? Promise.resolve(args.includes('--display') ? `designated => identifier "x" and certificate root = H"${root}"` : '') : new Promise((ok, no) => execFile(file, args, { encoding: 'utf8' }, (e, out) => (e ? no(e) : ok(out.trim())))));
const version = (app: string) => /<string>([\d.]+)<\/string>/.exec(fs.readFileSync(path.join(app, 'Contents/Info.plist'), 'utf8'))![1];
const zipOf = (dir: string, v: string, id?: string) => { const app = bundle(path.join(dir, `new-${v}`, '小屋.app'), v, id), zip = path.join(dir, `${v}.zip`); execFileSync('/usr/bin/ditto', ['-c', '-k', '--keepParent', app, zip]); return zip; };
function swapper(dir: string, o: { root?: string; opener?: string } = {}) {
  const app = bundle(path.join(dir, 'Applications', '小屋.app'), '4.0.0'), updates = path.join(dir, 'updates'); let finished: Promise<void> = Promise.resolve(); fs.mkdirSync(updates, { recursive: true });
  // The script waits for a process that has ended already, and opens nothing.
  const start = (args: string[]) => { const a = [...args]; a[5] = o.opener ?? '/usr/bin/true'; finished = new Promise((ok) => execFile('/bin/sh', a, () => ok())); }, gone = execFileSync('/bin/sh', ['-c', 'echo $$'], { encoding: 'utf8' }).trim();
  const make = (v: string) => createMac({ bundle: app, dir: updates, version: v, pid: Number(gone), run: runner(o.root), root: ROOT, start }); return { app, updates, make, finished: () => finished };
}
test('macOS: unpack, check, swap, and drop the old copy only after the new one is up', mac, async (t) => {
  const dir = temp(t), s = swapper(dir), old = s.make('4.0.0'); assert.equal(old.blocked(), ''); const staged = await old.stage(zipOf(dir, '4.1.0'), '4.1.0');
  assert.equal(await old.swap(staged, '4.1.0'), true); await s.finished(); assert.equal(version(s.app), '4.1.0'); assert.equal(fs.readFileSync(path.join(s.updates, 'install-status'), 'utf8'), 'installed');
  const receipt = JSON.parse(fs.readFileSync(path.join(s.updates, 'install-receipt.json'), 'utf8')) as Record<string, string>; assert.deepEqual(Object.keys(receipt), ['bundle', 'backup', 'version']); assert.match(path.basename(receipt.backup), /^\.小屋\.app\.previous-[a-f0-9]{24}$/); assert.equal(version(receipt.backup), '4.0.0');
  const now = s.make('4.1.0'); assert.ok(now.waiting()); assert.deepEqual(await now.confirm(), { done: true }); assert.ok(!fs.existsSync(receipt.backup)); assert.ok(!now.waiting()); assert.deepEqual(fs.readdirSync(s.updates), []); assert.deepEqual(await now.confirm(), { done: false });
});
test('macOS: a copy that will not open is taken back', mac, async (t) => {
  const dir = temp(t), s = swapper(dir, { opener: '/usr/bin/false' }), old = s.make('4.0.0'); await old.swap(await old.stage(zipOf(dir, '4.1.0'), '4.1.0'), '4.1.0'); await s.finished(); assert.equal(version(s.app), '4.0.0');
  const r = await old.confirm(); assert.equal(r.done, false); assert.match(r.warning!, /没有装上/); assert.ok(!old.waiting()); assert.deepEqual(fs.readdirSync(path.dirname(s.app)), ['小屋.app']);
});
test('macOS: a wrong signature, app or version is never installed', mac, async (t) => {
  const dir = temp(t), forged = swapper(path.join(dir, 'a'), { root: 'cd'.repeat(20) }).make('4.0.0'); await assert.rejects(forged.stage(zipOf(dir, '4.1.0'), '4.1.0'), /更新包不对/); const s = swapper(path.join(dir, 'b')), m = s.make('4.0.0');
  await assert.rejects(m.stage(zipOf(dir, '4.1.0'), '4.2.0'), /更新包不对/); await assert.rejects(m.stage(zipOf(dir, '4.3.0', 'com.other'), '4.3.0'), /更新包不对/); assert.deepEqual(fs.readdirSync(s.updates), []);
  bundle(s.app, '4.9.0'); assert.equal(await m.swap('/nowhere', '4.1.0'), false, 'a newer copy installed by hand stays');
  assert.match(createMac({ bundle: '/Volumes/小屋/小屋.app', dir, version: '4.0.0' }).blocked(), /应用程序/); assert.match(createMac({ bundle: '/private/var/folders/x/AppTranslocation/1/d/小屋.app', dir, version: '4.0.0' }).blocked(), /应用程序/);
  fs.writeFileSync(path.join(s.updates, 'install-receipt.json'), JSON.stringify({ bundle: s.app, backup: path.join(dir, 'b', 'Applications', '小屋.app'), version: '4.9.0' })); fs.writeFileSync(path.join(s.updates, 'install-status'), 'installed'); await s.make('4.9.0').confirm(); assert.ok(fs.existsSync(s.app), 'a receipt that names something else deletes nothing');
});
/** What an update leaves behind when it was cut off. `old` makes the copy it had put aside. */
function cut(s: ReturnType<typeof swapper>, status: string, o: { version?: string; old?: string; bundle?: string } = {}) {
  const app = o.bundle ?? s.app, backup = path.join(path.dirname(app), `.${path.basename(app)}.previous-${'0f'.repeat(12)}`); if (o.old) bundle(backup, o.old);
  fs.mkdirSync(path.join(s.updates, 'staged-4.1.0'), { recursive: true }); fs.writeFileSync(path.join(s.updates, 'install.sh'), 'x'); fs.writeFileSync(path.join(s.updates, 'install-receipt.json'), JSON.stringify({ bundle: app, backup, version: o.version ?? '4.1.0' })); fs.writeFileSync(path.join(s.updates, 'install-status'), status); return backup;
}
test('macOS: an update that was cut off is over at the next start', mac, async (t) => {
  const dir = temp(t); let n = 0; const fresh = () => swapper(path.join(dir, String(++n))), alone = (s: ReturnType<typeof swapper>) => assert.deepEqual([fs.readdirSync(s.updates), fs.readdirSync(path.dirname(s.app))], [[], [path.basename(s.app)]]);
  const a = fresh(); cut(a, 'pending'); const r = await a.make('4.0.0').confirm(); assert.equal(r.done, false); assert.match(r.warning!, /没有装上/); alone(a); assert.deepEqual(await a.make('4.0.0').confirm(), { done: false }, 'and it is said once');
  const b = fresh(); cut(b, 'pending', { bundle: path.join(path.dirname(b.app), '改过的名字.app') }); await b.make('4.0.0').confirm(); alone(b);
  const c = fresh(); cut(c, 'installed', { old: '3.9.0', version: '3.9.9' }); assert.deepEqual(await c.make('4.0.0').confirm(), { done: false }, 'a newer copy put there by hand: nothing to say'); alone(c);
  const d = fresh(); cut(d, 'pending', { old: '3.9.0', version: '4.0.0' }); assert.deepEqual(await d.make('4.0.0').confirm(), { done: true }, 'swapped, and cut before it was written down'); alone(d);
  const e = fresh(); fs.writeFileSync(path.join(e.updates, 'install-receipt.json'), '{"bun'); await e.make('4.0.0').confirm(); alone(e);
});
test('macOS: the only good copy is never given up, and the person can still go on', mac, async (t) => {
  const dir = temp(t), s = swapper(dir, { root: 'cd'.repeat(20) }), backup = cut(s, 'installed', { old: '3.9.0', version: '4.0.0' }), m = s.make('4.0.0');
  for (let i = 0; i < 2; i++) { const r = await m.confirm(); assert.match(r.warning!, /还没收尾/); assert.ok(fs.existsSync(backup) && m.waiting()); }
  const u = state({ platform: 'darwin', arch: 'arm64', bundle: s.app, mac: m, fetch: github('4.1.0', { 'FlowCabin-4.1.0-mac-arm64.zip': Buffer.from('zip') }).fetch }, s.updates); await u.u.check(); await u.u.install();
  assert.deepEqual(u.opened, ['https://github.com/ooooooomygosh/Flow-Cabin/releases/tag/v4.1.0']); assert.deepEqual([u.u.state().status, u.u.state().message, u.quits()], ['available', '上次更新没有收尾，这次要自己下载', 0]); assert.ok(fs.existsSync(backup));
});
test('macOS: after a cut-off update the next one goes through', mac, async (t) => {
  const dir = temp(t), s = swapper(dir), zip = fs.readFileSync(zipOf(dir, '4.1.0')); cut(s, 'pending', { version: '4.0.9' }); const m = s.make('4.0.0');
  const u = state({ platform: 'darwin', arch: 'arm64', bundle: s.app, mac: m, fetch: github('4.1.0', { 'FlowCabin-4.1.0-mac-arm64.zip': zip }).fetch }, s.updates); await u.u.ready(); u.u.stop(); assert.match(u.u.state().message!, /没有装上/);
  await u.u.check(); await u.u.install(); assert.equal(u.u.state().status, 'ready'); await u.u.install(); await s.finished(); assert.deepEqual([u.quits(), u.opened.length, version(s.app)], [1, 0, '4.1.0']); assert.deepEqual(await s.make('4.1.0').confirm(), { done: true });
});

const state = (o: Partial<Parameters<typeof createUpdater>[0]>, dir: string) => { const seen: UpdateState[] = [], opened: string[] = [], ran: string[][] = []; let quits = 0; const u = createUpdater({ version: '4.0.0', dir, packaged: true, fetch: async () => { throw new Error('net::ERR_INTERNET_DISCONNECTED'); }, changed: (s) => seen.push(s), openExternal: (x) => opened.push(x), quit: () => { quits++; }, launch: (f, a) => ran.push([f, ...a]), ...o }); return { u, seen, opened, ran, quits: () => quits }; };
test('nothing is asked of the network in development, and nothing is installed without a click', async (t) => {
  let calls = 0; const dev = state({ packaged: false, fetch: async () => { calls++; return new Response(); } }, temp(t)); assert.equal((await dev.u.check()).status, 'idle'); await dev.u.install(); await dev.u.ready(); dev.u.stop(); assert.equal(calls, 0);
  const setup = Buffer.from('setup'), dir = temp(t), g = github('4.1.0', { 'FlowCabin-4.1.0-x64-setup.exe': setup }, 'latest.yml'), w = state({ platform: 'win32', fetch: g.fetch }, dir);
  const [a, b] = await Promise.all([w.u.check(), w.u.check()]); assert.equal(a, b); assert.deepEqual([a.status, a.version, a.message], ['available', '4.1.0', undefined]); assert.ok(!g.seen.some((x) => x.endsWith('.exe')), 'found, not fetched');
  await Promise.all([w.u.install(), w.u.install()]); assert.equal(w.u.state().status, 'ready'); assert.equal(g.seen.filter((x) => x.endsWith('.exe')).length, 1); assert.deepEqual([w.ran.length, w.quits()], [0, 0]); assert.equal((await w.u.check()).status, 'ready');
  await w.u.install(); assert.deepEqual(w.ran, [[path.join(dir, 'FlowCabin-4.1.0-x64-setup.exe'), '--updated', '/S', '--force-run']]); assert.equal(w.quits(), 1);
  assert.deepEqual([...new Set(w.seen.map((x) => x.status))], ['checking', 'available', 'downloading', 'ready']); const next = state({ version: '4.1.0', platform: 'win32' }, dir); await next.u.ready(); next.u.stop(); assert.deepEqual(fs.readdirSync(dir), []);
});
test('states are plain words', async (t) => {
  const off = await state({ platform: 'win32' }, temp(t)).u.check(); assert.equal(off.status, 'error'); assert.match(off.message!, /连不上 GitHub/);
  assert.equal((await state({ platform: 'win32', fetch: github('4.0.0', { 'FlowCabin-4.0.0-x64-setup.exe': Buffer.from('x') }, 'latest.yml').fetch }, temp(t)).u.check()).status, 'current');
  assert.match((await state({ platform: 'win32', fetch: github('4.1.0', {}, 'latest.yml').fetch }, temp(t)).u.check()).message!, /还没传完/);
  const p = state({ platform: 'win32', portable: true, fetch: github('4.1.0', { 'FlowCabin-4.1.0-x64-setup.exe': Buffer.from('x') }, 'latest.yml').fetch }, temp(t)); assert.match((await p.u.check()).message!, /便携版/); await p.u.install(); assert.deepEqual(p.opened, ['https://github.com/ooooooomygosh/Flow-Cabin/releases/tag/v4.1.0']);
});
test('what lay ready is looked at once more before it is installed', async (t) => {
  const name = 'FlowCabin-4.1.0-x64-setup.exe', dir = temp(t), w = state({ platform: 'win32', fetch: github('4.1.0', { [name]: Buffer.from('setup') }, 'latest.yml').fetch }, dir); await w.u.check(); await w.u.install(); assert.equal(w.u.state().status, 'ready');
  fs.writeFileSync(path.join(dir, name), 'setu\0'); await w.u.install(); assert.deepEqual([w.ran.length, w.quits()], [0, 0]); assert.equal(w.u.state().status, 'error'); assert.match(w.u.state().message!, /下坏了/); assert.ok(!fs.existsSync(path.join(dir, name)));
  await w.u.install(); assert.equal(w.u.state().status, 'ready'); await w.u.install(); assert.deepEqual([w.ran.length, w.quits()], [1, 1]);
});
test('macOS: an unpacked copy that was touched afterwards is not put in place', mac, async (t) => {
  const dir = temp(t), app = bundle(path.join(dir, 'Applications', '小屋.app'), '4.0.0'), updates = path.join(dir, 'updates'), started: string[][] = []; fs.mkdirSync(updates); let sound = true;
  const m = createMac({ bundle: app, dir: updates, version: '4.0.0', pid: 1, root: ROOT, start: (a) => void started.push(a), run: (f, a) => (!sound && a.includes('--verify') ? Promise.reject(new Error('a sealed resource is missing or invalid')) : runner()(f, a)) });
  const staged = await m.stage(zipOf(dir, '4.1.0'), '4.1.0'); sound = false; await assert.rejects(m.swap(staged, '4.1.0')); assert.equal(started.length, 0); assert.ok(!m.waiting()); sound = true; assert.equal(await m.swap(staged, '4.1.0'), true); assert.equal(started.length, 1);
});
