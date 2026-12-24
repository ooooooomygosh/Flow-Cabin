import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDocs, goodKey } from '../../electron/store/docs.ts';
import { bundle, createBackups, readBundle } from '../../electron/store/backups.ts';
import { renameSoon } from '../../electron/store/files.ts';

const temp = (t: { after(f: () => void): void }) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const on = (dir: string, key: string) => JSON.parse(fs.readFileSync(path.join(dir, `${key}.json`), 'utf8')) as unknown;

test('document names', () => {
  for (const k of ['library', 'days-2026-12', 'v3-import']) assert.ok(goodKey(k));
  for (const k of ['../x', 'a/b', '', '.hidden', 'a.b', 'con', 'x'.repeat(65), 3, null]) assert.ok(!goodKey(k), String(k));
});

test('the last of many quick saves wins, and nothing half-written stays', async (t) => {
  const dir = temp(t), docs = createDocs(dir);
  await Promise.all(Array.from({ length: 50 }, (_, i) => docs.save('a', JSON.stringify({ i })))); assert.deepEqual(on(dir, 'a'), { i: 49 });
  assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp'))); await assert.rejects(docs.save('../a', '1')); assert.throws(() => docs.saveSync('a', '{'));
  assert.deepEqual(docs.load(), { a: { i: 49 } });
});

test('a synchronous save beats one that is still being written', async (t) => {
  const dir = temp(t), docs = createDocs(dir), slow = docs.save('a', '{"v":1}'); docs.saveSync('a', '{"v":2}'); assert.deepEqual(on(dir, 'a'), { v: 2 }); await slow; assert.deepEqual(on(dir, 'a'), { v: 2 });
  const late = docs.save('b', '{"v":3}'); docs.flushSync(); assert.deepEqual(on(dir, 'b'), { v: 3 }); await late; assert.deepEqual(on(dir, 'b'), { v: 3 }); assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith('.tmp')));
});

test('a file that a virus scanner holds for a moment still gets its name', async (t) => {
  const dir = temp(t), from = path.join(dir, 'a.tmp'), to = path.join(dir, 'a'), real = fs.promises.rename, trouble = (code: string) => Object.assign(new Error(code), { code }); let held = 3; fs.writeFileSync(from, 'x');
  const mock = t.mock.method(fs.promises, 'rename', async (a: string, b: string) => { if (held-- > 0) throw trouble('EPERM'); return real(a, b); });
  await renameSoon(from, to); assert.equal(fs.readFileSync(to, 'utf8'), 'x'); assert.equal(mock.mock.callCount(), 4);
  await assert.rejects(renameSoon(from, to), /ENOENT/); assert.equal(mock.mock.callCount(), 5, 'what is not there is not waited for');
});

test('a damaged file falls back to the copy before it', async (t) => {
  const dir = temp(t), said: string[] = [], first = createDocs(dir); await first.save('a', '{"v":1}'); await first.save('a', '{"v":2}'); await first.save('b', '{"v":1}');
  fs.writeFileSync(path.join(dir, 'a.json'), '{"v":'); fs.writeFileSync(path.join(dir, 'b.json'), ''); fs.writeFileSync(path.join(dir, 'c.json.1-1.tmp'), 'x');
  const docs = createDocs(dir, (m) => said.push(m)); assert.deepEqual(docs.load(), { a: { v: 1 } }); assert.equal(said.length, 2); assert.ok(fs.existsSync(path.join(dir, 'a.json.corrupt'))); assert.ok(!fs.existsSync(path.join(dir, 'c.json.1-1.tmp')));
  // The power went out between the two renames: only the earlier copy exists.
  await docs.save('a', '{"v":5}'); fs.rmSync(path.join(dir, 'a.json')); assert.deepEqual(createDocs(dir).get('a'), { v: 1 });
});

test('one backup a day, fourteen kept, and one before every restore', async (t) => {
  const dir = temp(t), docs = createDocs(dir); let now = Date.UTC(2026, 0, 1, 12); const backups = createBackups({ dir: path.join(dir, 'backups'), docs, version: '4.0.0', now: () => now });
  assert.equal(backups.daily(), null, 'nothing to keep yet'); await docs.save('a', '{"day":0}');
  for (let d = 0; d < 20; d++) { await docs.save('a', JSON.stringify({ day: d })); assert.ok(backups.daily()); assert.equal(backups.daily(), null, 'once a day'); now += 24 * 3600e3; }
  assert.equal(backups.list().length, 14); assert.ok(backups.list()[0].at > backups.list()[13].at);
  await docs.save('extra', '{"x":1}'); const old = backups.list()[5]; await backups.restore(backups.read(old.id));
  assert.deepEqual(on(dir, 'a'), { day: 14 }); assert.ok(!fs.existsSync(path.join(dir, 'extra.json')), 'what was not there then is gone');
  await docs.save('a', '{"day":"stale"}'); docs.saveSync('a', '{"day":"stale"}'); assert.deepEqual(on(dir, 'a'), { day: 14 }, 'the page that still holds old values cannot write them back');
  docs.load(); await docs.save('a', '{"day":"new"}'); assert.deepEqual(on(dir, 'a'), { day: 'new' });
  const before = backups.list().find((b) => b.reason === 'before-restore')!; assert.deepEqual(backups.read(before.id).docs, { a: { day: 19 }, extra: { x: 1 } }); assert.throws(() => backups.read('../../etc/passwd'), /已经不在了/);
});

test('an exported file comes back, others are turned away in plain words', () => {
  const data = Buffer.from(JSON.stringify(bundle({ library: { shelf: [] } }, '4.0.0', 5))); assert.deepEqual(readBundle(data).docs, { library: { shelf: [] } });
  assert.throws(() => readBundle(Buffer.from('{')), /读不出来/); assert.throws(() => readBundle(Buffer.from('{"a":1}')), /不是心流小屋/); assert.throws(() => readBundle(Buffer.from(JSON.stringify({ ...bundle({ a: {} }, '9'), format: 2 }))), /更新/);
  assert.throws(() => readBundle(Buffer.from(JSON.stringify(bundle({ '../a': {} }, '4')))), /没有导入/); assert.throws(() => readBundle(Buffer.from(JSON.stringify(bundle({}, '4')))), /空的/); assert.throws(() => readBundle(Buffer.from([0x1f, 0x8b, 1, 2])), /读不出来/);
});

const left = (dir: string) => fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'));
const locked = async (dir: string, work: () => Promise<void>) => { fs.chmodSync(dir, 0o555); try { await work(); } finally { fs.chmodSync(dir, 0o755); } };
const unless = { skip: process.platform === 'win32' || process.getuid?.() === 0 }; // folders cannot be locked there
test('a restore that fails changes nothing, and saving goes on', unless, async (t) => {
  const dir = temp(t), docs = createDocs(dir); for (const k of ['a', 'b', 'c']) await docs.save(k, '{"now":1}');
  await locked(dir, () => assert.rejects(docs.replace({ a: { old: 1 } })));
  // The third document cannot get its name, when two already have theirs.
  fs.mkdirSync(path.join(dir, 'c.json.bak/x'), { recursive: true }); await assert.rejects(docs.replace({ a: { old: 1 }, b: { old: 1 }, c: { old: 1 }, d: { old: 1 } }));
  for (const k of ['a', 'b', 'c']) assert.deepEqual(on(dir, k), { now: 1 }); assert.ok(!fs.existsSync(path.join(dir, 'd.json'))); assert.deepEqual(left(dir), []);
  await docs.save('a', '{"now":2}'); assert.deepEqual(on(dir, 'a'), { now: 2 });
  // Another one fails while it takes away what the backup does not have.
  fs.rmSync(path.join(dir, 'c.json.bak'), { recursive: true }); await docs.replace({ a: { old: 1 } }); assert.deepEqual(docs.keys(), ['a']); assert.deepEqual(left(dir), []);
});
test('a restore is heard of, also for what it takes away', async (t) => {
  const docs = createDocs(temp(t)), heard: Record<string, unknown> = {}; await docs.save('pets', '{"typeAlong":false}'); await docs.save('a', '{"now":1}'); docs.onSave((key, value) => { heard[key] = value; assert.deepEqual(docs.get(key), value); });
  await docs.replace({ a: { old: 1 }, b: {} }); assert.deepEqual(heard, { a: { old: 1 }, b: {}, pets: undefined });
});
test('a restore waits for the save that is on its way', async (t) => {
  const dir = temp(t), docs = createDocs(dir), slow = docs.save('a', '{"now":1}'); await docs.replace({ a: { old: 1 } }); await slow; assert.deepEqual(on(dir, 'a'), { old: 1 });
});
test('a save that fails leaves nothing behind and is made up for', unless, async (t) => {
  const dir = temp(t), docs = createDocs(dir); await docs.save('a', '{"v":1}'); await locked(dir, async () => { await assert.rejects(docs.save('a', '{"v":2}')); docs.flushSync(); }); assert.deepEqual(on(dir, 'a'), { v: 1 }); docs.flushSync(); assert.deepEqual(on(dir, 'a'), { v: 2 }); assert.deepEqual(left(dir), []);
  // The file itself is written, and only its name is refused.
  fs.rmSync(path.join(dir, 'a.json.bak')); fs.mkdirSync(path.join(dir, 'a.json.bak/x'), { recursive: true }); await assert.rejects(docs.save('a', '{"v":3}')); assert.deepEqual(left(dir), []);
  const b = path.join(dir, 'backups'); fs.mkdirSync(b); fs.writeFileSync(path.join(b, '1-daily.json.gz.tmp'), 'half'); createBackups({ dir: b, docs, version: '4' }); assert.deepEqual(left(b), []);
});
test('what cannot be read for the moment is neither put aside nor written over', unless, async (t) => {
  const dir = temp(t), file = path.join(dir, 'a.json'), said: string[] = []; const first = createDocs(dir); await first.save('a', '{"v":1}'); await first.save('a', '{"v":2}'); fs.chmodSync(file, 0);
  const docs = createDocs(dir, () => {}, { tell: (what, key) => said.push(`${what} ${key}`), rescue: () => assert.fail('it is not damaged') }); assert.deepEqual(docs.load(), { a: { v: 1 } }, 'the copy is better than nothing');
  await docs.save('a', '{"v":"old"}'); docs.saveSync('a', '{"v":"old"}'); docs.flushSync(); assert.deepEqual(fs.readdirSync(dir).sort(), ['a.json', 'a.json.bak']); assert.deepEqual(said, ['held a']);
  fs.chmodSync(file, 0o644); assert.deepEqual(on(dir, 'a'), { v: 2 }); assert.deepEqual(docs.load(), { a: { v: 2 } }); await docs.save('a', '{"v":3}'); assert.deepEqual(on(dir, 'a'), { v: 3 });
});
test('when file and copy are both damaged, the newest backup has it', async (t) => {
  const dir = temp(t), said: string[] = [], first = createDocs(dir); let now = 1e12; const old = createBackups({ dir: path.join(dir, 'backups'), docs: first, version: '4', now: () => now });
  await first.save('a', '{"day":1}'); await first.save('b', '{"x":1}'); old.make('daily'); now += 864e5; await first.save('a', '{"day":2}'); old.make('daily'); for (const f of ['a.json', 'a.json.bak', 'c.json']) fs.writeFileSync(path.join(dir, f), '');
  const docs = createDocs(dir, () => {}, { rescue: (key) => backups.latest(key), tell: (what, key) => said.push(`${what} ${key}`) }), backups = createBackups({ dir: path.join(dir, 'backups'), docs, version: '4' });
  assert.deepEqual(docs.load(), { a: { day: 2 }, b: { x: 1 } }); assert.deepEqual(said.sort(), ['lost c', 'rescued a']); assert.deepEqual(on(dir, 'a'), { day: 2 }); said.length = 0; docs.load(); assert.deepEqual(said, [], 'it is said once');
});

test('photos travel in an exported file only, and a file without them is as good as ever', async (t) => {
  const dir = temp(t), docs = createDocs(dir), b = createBackups({ dir: path.join(dir, 'backups'), docs, version: '4.0.0' }), photos = [{ id: 'a', at: 1, room: 'desk', text: '', pic: 'UklGRg==' }];
  const file = (more: object) => Buffer.from(JSON.stringify({ ...bundle({ plan: { items: [1] } }, '4.0.0', 1), ...more })), got = readBundle(file({ photos })); assert.deepEqual(got.photos, photos);
  assert.ok(!('photos' in readBundle(file({})))); assert.ok(!('photos' in readBundle(file({ photos: 'x' })))); await b.restore(got); docs.load(); b.make('daily'); assert.deepEqual(docs.all(), { plan: { items: [1] } }); for (const x of b.list()) assert.ok(!('photos' in b.read(x.id)));
});
