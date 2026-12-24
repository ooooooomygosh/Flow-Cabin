// Look at the app without opening a window.
//   node scripts/shot.mjs <out.png> "<query>" [--size 1440x900] [--wait 1500] [--do "js"] [--hover sel] [--click sel] [--port 5188]
// Several queries separated by | make out-0.png, out-1.png … Runs headless and muted. Starts its own dev server when none is up.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import net from 'node:net';
import { createServer } from 'vite';
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const all = (n) => a.flatMap((v, i) => (a[i - 1] === '--' + n ? [v] : []));
const [out = 'out.png', query = 'mock'] = a.filter((v, i) => !v.startsWith('--') && !(a[i - 1] ?? '').startsWith('--'));
const [w, h] = opt('size', '1440x900').split('x').map(Number);
const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
export function chrome() { const base = path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright'); const d = fs.readdirSync(base).filter((x) => /^chromium-\d+$/.test(x)).sort().at(-1); const dir = path.join(base, d); const find = (p, k) => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, f.name); if (f.isDirectory() && k > 0) { const r = f.name === 'MacOS' ? path.join(q, fs.readdirSync(q)[0]) : f.name === 'Frameworks' ? null : find(q, k - 1); if (r) return r; } else if (f.name === 'chrome') return q; } return null; }; return find(dir, 5); }
// at most three of these at a time on one machine: several people look at once
const slots = path.join(os.tmpdir(), 'cabin-shot'); fs.mkdirSync(slots, { recursive: true }); let slot; for (let t = 0; !slot; t++) { for (const n of [0, 1, 2]) { const f = path.join(slots, String(n)); try { const pid = +fs.readFileSync(f, 'utf8'); try { process.kill(pid, 0); } catch { fs.rmSync(f, { force: true }); } } catch { /* free */ } try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); slot = f; break; } catch { /* taken */ } } if (!slot) await new Promise((r) => setTimeout(r, 700)); }
process.on('exit', () => { try { fs.rmSync(slot, { force: true }); } catch { /* gone */ } });
let port = opt('port'), server; if (!port) { port = await free(); server = await createServer({ logLevel: 'error', cacheDir: path.join(os.tmpdir(), `vite-cabin-${process.pid}`), server: { port, strictPort: true, hmr: false, watch: null } }); await server.listen(); }
const b = await chromium.launch({ executablePath: chrome(), headless: true, args: ['--headless=new', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pg = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +opt('dpr', 1) });
const seen = new Set(); pg.on('console', (m) => { const t = m.text(); if (seen.has(t.slice(0, 120)) || t.includes('React DevTools') || t.startsWith('[vite]')) return; seen.add(t.slice(0, 120)); if (['error', 'warning'].includes(m.type()) || t.startsWith('#')) console.log(m.type(), t.slice(0, 900)); }); pg.on('pageerror', (e) => console.log('PAGE ERROR', e.stack?.slice(0, 900)));
const qs = query.split('|'); for (const [i, q] of qs.entries()) {
  await pg.goto(`http://127.0.0.1:${port}/?${q}`); await pg.waitForSelector('.app,.mini,.pl,.dw', { timeout: 40000 }).catch(() => console.log('page did not mount')); await pg.evaluate(() => document.fonts.ready); await pg.waitForFunction(() => window.dev || document.querySelector('.mini,.pl,.dw'), null, { timeout: 15000 }).catch(() => {});
  for (const s of all('do')) { const r = await pg.evaluate(/\bawait\b/.test(s) ? `(async () => { ${s} })()` : s).catch((e) => 'do failed: ' + e.message); if (r !== undefined && r !== null) console.log('do →', typeof r === 'string' ? r : JSON.stringify(r)); }
  for (const s of all('click')) await pg.click(s, { timeout: 5000 }).catch((e) => console.log('click failed', s, e.message.slice(0, 200))); for (const s of all('hover')) await pg.hover(s, { timeout: 5000 }).catch((e) => console.log('hover failed', s));
  await pg.waitForTimeout(+opt('wait', 1500)); const f = qs.length > 1 ? out.replace(/\.png$/, `-${i}.png`) : out; await pg.screenshot({ path: f }); console.log('saved', path.resolve(f));
}
await b.close(); await server?.close(); if (server) fs.rmSync(path.join(os.tmpdir(), `vite-cabin-${process.pid}`), { recursive: true, force: true }); process.exit(0);
