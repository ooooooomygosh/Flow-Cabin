import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import type { Presses } from '../../src/shared/types.ts';
import { again, createBatch, createKeys, createReader, helpers, pace, type Helper } from '../../electron/shell/keys.ts';

const root = path.resolve(import.meta.dirname, '../..'), wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(fn: () => unknown, ms = 8000): Promise<void> { for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`waited too long for ${fn}`); await wait(10); } }

test('what the helper says is read however it arrives', () => {
  const heard: Presses[] = []; let ready = 0; const read = createReader({ ready: () => { ready++; }, presses: (p) => heard.push(p) });
  read('rea'); assert.equal(ready, 0); read('dy\nk'); assert.equal(ready, 1); read(' 3\nc 1\nk 2'); assert.deepEqual(heard, [{ keys: 3, clicks: 1 }], 'one message for what came together'); read('\n'); assert.deepEqual(heard.pop(), { keys: 2, clicks: 0 });
  read('\xef\xbb\xbfready\r\nk 1\r\n'); assert.equal(ready, 2, 'the way Windows writes'); assert.deepEqual(heard.pop(), { keys: 1, clicks: 0 });
  heard.length = 0; read('k\nk -1\nk 1e3\nk 99999\nx 4\nk 0\n\nError: k 1\n'); read('x'.repeat(5000)); read('\nk 4\n'); assert.deepEqual(heard, [{ keys: 4, clicks: 0 }], 'anything else is not a press');
});
test('the first press goes out at once, the next ones together', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const sent: Presses[] = [], b = createBatch((p) => sent.push(p));
  b.add({ keys: 1, clicks: 0 }); assert.deepEqual(sent, [{ keys: 1, clicks: 0 }]); b.add({ keys: 2, clicks: 0 }); b.add({ keys: 0, clicks: 1 }); assert.equal(sent.length, 1); t.mock.timers.tick(16); assert.deepEqual(sent[1], { keys: 2, clicks: 1 });
  b.add({ keys: 1, clicks: 0 }); assert.equal(sent.length, 2); t.mock.timers.tick(16); assert.equal(sent.length, 3); t.mock.timers.tick(500); assert.equal(sent.length, 3, 'silence is not sent'); b.add({ keys: 1, clicks: 0 }); assert.equal(sent.length, 4, 'and after it the first one is at once again');
  b.add({ keys: 9, clicks: 9 }); b.drop(); t.mock.timers.tick(500); assert.equal(sent.length, 4, 'what waits when it stops is forgotten');
});
test('it looks less often when nobody types, and gives up on what keeps dying', () => {
  assert.deepEqual([0, 9999, 10_000, 1e9].map((ms) => pace(ms)), [14, 14, 60, 60]); assert.equal(pace(0, 20), 20); assert.deepEqual([1, 2, 3, 4, 5, 9].map(again), [2000, 4000, 8000, 16_000, null, null]);
  for (const [file, quick] of [['keys.c', 14], ['keys.cs', 15]] as const) { const s = fs.readFileSync(path.join(root, 'electron/native', file), 'utf8'), n = (k: string) => Number(new RegExp(`\\b${k} = (\\d+)`).exec(s)?.[1]); assert.deepEqual([n('QUICK'), n('SLOW'), n('CALM')], [quick, 60, 10_000], file); }
});
test('which key it was cannot be known', () => {
  const read = (f: string) => fs.readFileSync(path.join(root, 'electron', f), 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), all = ['native/keys.c', 'native/keys.cs', 'shell/keys.ts'].map(read).join('\n');
  assert.doesNotMatch(all, /EventTap|KeyState\((?!int key\)|LEFT_BUTTON\))|GetRawInputData|SetWindowsHook|kCGKeyboardEventKeycode|addGlobalMonitor|ToUnicode/);
});
test('the best helper first, and none where nothing can count', async (t) => {
  const native = fs.mkdtempSync(path.join(os.tmpdir(), "cabin-keys-it's-")), o = { native, parent: 7 }; t.after(() => fs.rmSync(native, { recursive: true, force: true }));
  const names = async (platform: NodeJS.Platform, fresh = false) => (await helpers({ ...o, platform, fresh: async () => fresh })).map((h) => h.name);
  assert.deepEqual(await names('darwin'), ['script']); assert.deepEqual(await names('win32'), []); assert.deepEqual(await names('linux'), []);
  for (const f of ['keys', 'keys.cs']) fs.writeFileSync(path.join(native, f), ''); assert.deepEqual(await names('darwin'), ['native', 'script']); assert.deepEqual(await names('darwin', true), ['script'], 'macOS would ask the person about a downloaded one'); assert.deepEqual(await names('linux'), []);
  const [win] = await helpers({ ...o, platform: 'win32' }), line = win.args.at(-1)!; assert.match(line, /\[CabinKeys\]::Run\(7\)$/); assert.ok(line.includes(`ReadAllText('${path.join(native, 'keys.cs').replace("'", "''")}')`), line); assert.doesNotMatch(win.args.join(' '), /"|Bypass|Encoded/);
});
test('a downloaded one is trusted as soon as somebody has let the app in', { skip: process.platform !== 'darwin' }, async (t) => {
  const native = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-keys-')), file = path.join(native, 'keys'); t.after(() => fs.rmSync(native, { recursive: true, force: true })); fs.writeFileSync(file, '');
  const best = async (mark: string) => { execFileSync('/usr/bin/xattr', ['-w', 'com.apple.quarantine', `${mark};69bceda7;Edge;A`, file]); return (await helpers({ platform: 'darwin', native, parent: 7 }))[0].name; };
  assert.equal(await best('0181'), 'script'); assert.equal(await best('01c1'), 'native'); assert.equal(await best('0281'), 'script'); assert.equal(await best('03c1'), 'native'); assert.equal(await best('?'), 'script');
});

const says = (name: string, code: string): Helper => ({ name, file: process.execPath, args: ['-e', code], stdin: 'pipe' }), STAY = `process.stdin.on('end', () => process.exit()).resume();`;
test('it counts while it is wanted, and one that does not work makes room for the next', async (t) => {
  const sent: Presses[] = [], log: string[] = [], keys = createKeys({ helpers: async () => [{ ...says('missing', ''), file: '/nowhere/keys' }, says('broken', 'process.exit(3)'), says('good', `console.log('ready'); ${STAY} setTimeout(() => console.log('k 1'), 50)`)], send: (p) => sent.push(p), log: (m) => log.push(m) }); t.after(() => keys.want(false));
  assert.equal(keys.counting(), ''); keys.want(true); keys.want(true); await until(() => sent.length); assert.equal(keys.counting(), 'good'); assert.deepEqual(sent, [{ keys: 1, clicks: 0 }]); assert.match(log.join('\n'), /missing .*ENOENT\nkeys: broken ended \(3\)/);
  keys.want(false); assert.equal(keys.counting(), ''); await wait(150); assert.equal(sent.length, 1); assert.equal(log.length, 2, 'being stopped is no trouble');
  keys.want(true); await until(() => sent.length === 2); assert.equal(log.length, 2, 'it remembers which one works'); keys.want(false);
});
test('one that dies is started again, not for ever', async (t) => {
  let starts = 0; const log: string[] = [], keys = createKeys({ helpers: async () => [says('weak', `console.log('ready'); setTimeout(() => process.exit(1), 20)`)], send() {}, log: (m) => log.push(m), again: (n) => { starts = n; return n < 3 ? 5 : null; } }); t.after(() => keys.want(false));
  keys.want(true); await until(() => starts === 3); await wait(200); assert.equal(starts, 3); assert.equal(log.length, 3); assert.equal(keys.counting(), '');
  const slow: string[] = [], none = createKeys({ helpers: async () => [says('silent', STAY)], send() {}, log: (m) => slow.push(m), patience: 60 }); none.want(true); await until(() => slow.length); assert.match(slow[0], /never got ready/); none.want(false);
});
test('the compiled helper starts, and goes when it is let go', { skip: process.platform !== 'darwin' || !fs.existsSync(path.join(root, 'dist-electron/native/keys')) && 'not built' }, async () => {
  const c = spawn(path.join(root, 'dist-electron/native/keys'), { stdio: ['pipe', 'pipe', 'inherit'] }); let said = ''; c.stdout.on('data', (d) => { said += d; }); const end = new Promise((ok) => c.on('exit', ok));
  await until(() => said.startsWith('ready\n')); await wait(60); assert.equal(c.exitCode, null); c.stdin.end(); assert.equal(await end, 0);
});
