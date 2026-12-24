// Runs a built app hidden with an empty data folder and reads its report.
//   node build/smoke.ts <executable> [app folder] [--out dir] [--music dir]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const a = process.argv.slice(2), opt = (n: string, or: string) => { const i = a.indexOf(`--${n}`); return i < 0 ? or : a.splice(i, 2)[1]; };
const root = path.resolve(import.meta.dirname, '..'), out = path.resolve(opt('out', path.join(os.tmpdir(), 'cabin-smoke-out'))), music = path.resolve(opt('music', path.join(root, 'test/fixtures/audio')));
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-smoke-')); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
// The songs get words of their own beside them, the way people keep them.
const songs = fs.mkdtempSync(path.join(os.tmpdir(), 'cabin-smoke-songs-')); fs.cpSync(music, songs, { recursive: true });
for (const f of fs.readdirSync(songs, { recursive: true, encoding: 'utf8' })) if (/\.(m4a|mp3|flac|ogg|opus|wav)$/i.test(f)) { const l = path.join(songs, f.replace(/\.\w+$/, '.lrc')); if (!fs.existsSync(l)) fs.writeFileSync(l, '[00:00.10]唱到这一句\n[00:04.00]下一句在这里\n[00:08.00]最后一句\n'); }
const child = spawn(path.resolve(a[0]), a.slice(1), { env: { ...process.env, CABIN_SMOKE: '1', CABIN_SMOKE_DIR: data, CABIN_SMOKE_OUT: out, CABIN_SMOKE_MUSIC: songs }, stdio: ['ignore', 'inherit', 'inherit'] });
const timer = setTimeout(() => child.kill('SIGKILL'), 240_000), code = await new Promise<number | null>((ok) => { child.on('exit', ok); child.on('error', (e) => { console.error(e.message); ok(1); }); }); clearTimeout(timer);

let bad = code === 0 ? 0 : 1;
try {
  const report = JSON.parse(fs.readFileSync(path.join(out, 'smoke.json'), 'utf8')) as { failed: number; fatal: string; checks: { name: string; ok: boolean; ms: number; got?: unknown }[]; messages: string[] };
  for (const c of report.checks) if (!c.ok) { bad = 1; console.log(`FAILED  ${c.name}: ${JSON.stringify(c.got)}`); }
  if (report.fatal) { bad = 1; console.log(report.fatal); }
  // The page wrote this while it was closing: nothing typed in the last moment may be lost.
  const last = path.join(data, 'v4', 'smoke-last.json'); if (!fs.existsSync(last)) { bad = 1; console.log('FAILED  the last save before quitting is missing'); }
  console.log(`${report.checks.filter((c) => c.ok).length} of ${report.checks.length} checks passed, pictures in ${out}`);
} catch (e) { bad = 1; console.log(`no report: ${(e as Error).message} (exit code ${code})`); }
for (let i = 0; i < 10; i++) try { for (const d of [data, songs]) fs.rmSync(d, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 300)); } // Windows lets go slowly
process.exit(bad);
