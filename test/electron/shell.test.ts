import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fit } from '../../electron/shell/bounds.ts';
import { UNDER, shapeOf } from '../../src/mini/shape.ts';
import { createLog } from '../../electron/shell/log.ts';
import { backupTrouble, createSayer, diskTrouble } from '../../electron/shell/say.ts';
import { createState } from '../../electron/shell/state.ts';
import { guard, mergeInfo, notesFor, parseInfo, writeInfo } from '../../build/release.ts';

const main = { x: 0, y: 25, width: 1512, height: 919 }, side = { x: 1512, y: 0, width: 2560, height: 1440 }, L = { width: 1360, height: 850, minWidth: 1000, minHeight: 660 };
test('a window opens where it was, if that place still exists', () => {
  assert.deepEqual(fit(undefined, [main], L), { x: 76, y: 60, width: 1360, height: 850 }); const there = { x: 1800, y: 200, width: 1500, height: 1000 }; assert.deepEqual(fit(there, [main, side], L), there);
  assert.deepEqual(fit(there, [main], L), { x: 6, y: 25, width: 1500, height: 919 }, 'the second monitor is gone'); assert.deepEqual(fit({ x: 1500, y: 100, width: 1200, height: 800 }, [main], L).x, 312, 'pulled back in from the edge');
  assert.deepEqual(fit({ x: -200, y: 100, width: 1200, height: 800 }, [main], L), { x: 0, y: 100, width: 1200, height: 800 }); assert.equal(fit({ x: 0, y: 0, width: 200, height: 100 }, [main], L).width, 1000);
  const small = fit(undefined, [{ x: 0, y: 0, width: 900, height: 600 }], L); assert.deepEqual(small, { x: 0, y: 0, width: 900, height: 600 }); for (const odd of [null, {}, { x: 'a', y: 0, width: 1, height: 1 }, { x: NaN, y: 0, width: 1200, height: 800 }]) assert.equal(fit(odd, [main], L).width, 1360);
  const M = { width: 340, height: 96, minWidth: 260, minHeight: 84, maxWidth: 560, maxHeight: 420 }; assert.deepEqual(fit(undefined, [main], M, { right: 24, bottom: 24 }), { x: 1148, y: 824, width: 340, height: 96 }); assert.equal(fit({ x: 10, y: 50, width: 900, height: 900 }, [main], M).width, 560);
});
test('the shell remembers, and its log keeps no keys', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); const file = path.join(dir, 'shell/state.json'), s = createState(file); s.set({ version: '4.0.0' }); s.set({ maximized: true }); s.flush();
  assert.deepEqual(createState(file).get(), { version: '4.0.0', maximized: true }); fs.writeFileSync(file, '{'); assert.deepEqual(createState(file).get(), {});
  const log = createLog(path.join(dir, 'log.txt')); log('https://x/y?vkey=SECRET&a=1&token=SECRET'); assert.doesNotMatch(fs.readFileSync(path.join(dir, 'log.txt'), 'utf8'), /SECRET/);
});
test('the shell speaks when the room is up, one sentence after the other', async () => {
  const heard: string[] = [], wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), s = createSayer((x) => heard.push(x.text), 20, 60);
  s.say({ text: 'full' }, 'disk'); s.say({ text: 'full again' }, 'disk'); s.say({ text: 'letters' }); await wait(40); assert.deepEqual(heard, [], 'nobody is there yet');
  s.up(); await wait(40); assert.deepEqual(heard, ['full']); await wait(80); assert.deepEqual(heard, ['full', 'letters']); await wait(80);
  s.down(); s.say({ text: 'later' }); await wait(80); assert.equal(heard.length, 2, 'the page is loading again'); s.up(); await wait(40); assert.deepEqual(heard, ['full', 'letters', 'later']);
  const e = (code: string) => Object.assign(new Error('x'), { code }); assert.match(backupTrouble(e('ENOSPC')), /磁盘满了/); assert.match(backupTrouble(e('EACCES')), /写不进去/); assert.ok(diskTrouble(e('EROFS')) && !diskTrouble(e('ENOENT')) && !diskTrouble(null));
});

const info = (arch: string, v = '4.0.0') => `version: ${v}\nfiles:\n  - url: FlowCabin-${v}-mac-${arch}.zip\n    sha512: ${arch}==\n    size: 5\n  - url: FlowCabin-${v}-mac-${arch}.dmg\n    sha512: d==\n    size: 6\npath: FlowCabin-${v}-mac-${arch}.zip\nsha512: ${arch}==\nreleaseDate: '2026-12-23T0${arch.length}:00:00.000Z'\n`;
test('two update files become one', () => {
  const m = mergeInfo([parseInfo(info('arm64')), parseInfo(info('x64'))]); assert.deepEqual([m.files.length, m.path, m.releaseDate], [4, 'FlowCabin-4.0.0-mac-x64.zip', '2026-12-23T05:00:00.000Z']); assert.deepEqual(parseInfo(writeInfo(m)), m);
  assert.throws(() => mergeInfo([parseInfo(info('arm64')), parseInfo(info('x64', '4.0.1'))]), /differ/); assert.throws(() => mergeInfo([parseInfo(info('arm64')), parseInfo(info('arm64'))]), /x64/); assert.throws(() => parseInfo('a: b\n  what'), /unexpected/);
});
test('the release page shows one version', () => {
  const md = '# x\n\n## 4.0.1\n\n新的\n\n## 4.0.0\n\n旧的\n'; assert.match(notesFor(md, '4.0.1'), /arm64\.dmg[\s\S]*新的\n$/); assert.doesNotMatch(notesFor(md, '4.0.1'), /旧的/); assert.throws(() => notesFor(md, '4.0.2'));
  const { version } = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }; assert.ok(notesFor(fs.readFileSync(new URL('../../build/RELEASE-NOTES.md', import.meta.url), 'utf8'), version).length > 200, 'this version has notes');
});
test('only the tested commit is published', async () => {
  const sha = 'a'.repeat(40), other = 'b'.repeat(40), env = { GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/tags/v4.0.0', GITHUB_SHA: sha, GITHUB_REPOSITORY: 'o/r' }, at = (type: string, s: string) => ({ ref: 'refs/tags/v4.0.0', object: { type, sha: s } }), base = { env, version: '4.0.0', head: sha };
  assert.equal(await guard({ ...base, api: async () => at('commit', sha) }), 'v4.0.0'); assert.equal(await guard({ ...base, api: async (_m, e) => (e.includes('/git/tags/') ? { object: { type: 'commit', sha } } : at('tag', other)) }), 'v4.0.0', 'annotated');
  await assert.rejects(guard({ ...base, api: async () => at('commit', other) }), /tested commit/); await assert.rejects(guard({ ...base, version: '4.0.1', api: async () => at('commit', sha) }), /disagree/); await assert.rejects(guard({ ...base, head: other, api: async () => at('commit', sha) }), /checkout/); await assert.rejects(guard({ ...base, env: { ...env, GITHUB_REF: 'refs/heads/x' }, api: async () => at('commit', sha) }), /needs a tag/);
  const manual = { ...base, env: { ...env, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', DISPATCH_TAG: 'v4.0.0' } }, calls: string[] = []; assert.equal(await guard({ ...manual, api: async (m, e) => { calls.push(`${m} ${e}`); return at('commit', sha); } }), 'v4.0.0'); assert.equal(calls[0], 'POST repos/o/r/git/refs');
  await assert.rejects(guard({ ...manual, api: async () => { throw new Error('422'); } }), /exist already/);
});

test('the animals keep their place on the floor, half behind an edge, and come back when their screen is gone', () => {
  const main = { x: 0, y: 30, width: 1920, height: 948 }, side = { x: 1920, y: 0, width: 1280, height: 800 }, { w, h, ground } = shapeOf('m', 'cat'), M = { width: w, height: h, minWidth: 260, minHeight: 200, maxWidth: 560, maxHeight: 420 }, hang = { side: .6, top: .3, bottom: UNDER.paws }, corner = { right: 48, bottom: -UNDER.card }, floor = main.y + main.height;
  const standing = { x: 400, y: floor - ground - 2, width: w, height: h }; assert.deepEqual(fit(standing, [main, side], M, corner, hang), standing); assert.equal(fit({ ...standing, y: standing.y + 60 }, [main], M, corner, hang).y, standing.y, 'never lower than the floor');
  const behind = { ...standing, x: -200 }; assert.deepEqual(fit(behind, [main], M, corner, hang), behind); assert.equal(fit({ ...standing, x: -260 }, [main], M, corner, hang).x, Math.round(-w * .6));
  assert.deepEqual(fit({ ...standing, x: 2400, y: 300 }, [main], M, corner, hang), { x: main.width - w - 48, y: floor - h + UNDER.card, width: w, height: h });
  assert.equal(fit(standing, [main], M, corner).y, floor - h, 'other windows hang over nothing');
});
