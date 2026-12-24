// The real app in a headless, muted Chromium, with a tap on the final mix. Shared by the browser checks of player and ambience.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

function chrome() {
  const base = path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright'), dir = path.join(base, fs.readdirSync(base).filter((x) => /^chromium-\d+$/.test(x)).sort().at(-1));
  const find = (p, k) => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, f.name); if (f.isDirectory() && k > 0) { const r = f.name === 'MacOS' ? path.join(q, fs.readdirSync(q)[0]) : f.name === 'Frameworks' ? null : find(q, k - 1); if (r) return r; } else if (f.name === 'chrome') return q; } return null; };
  return find(dir, 5);
}
const tap = () => { // runs in the page before the app
  const all = new Set(), play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { all.add(this); return play.call(this); };
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode && !(this.context instanceof OfflineAudioContext)) window.lastStage = this; return link.call(this, to, ...rest); };
  window.sounding = () => [...all].filter((e) => !e.paused && !e.ended).length;
  window.wav = (sec, fn, sr = 44100) => { // 32-bit float stereo, fn(t, channel)
    const n = Math.round(sec * sr), b = new ArrayBuffer(44 + n * 8), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); d.setUint32(4, 36 + n * 8, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 3, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 8, true); d.setUint16(32, 8, true); d.setUint16(34, 32, true); s(36, 'data'); d.setUint32(40, n * 8, true);
    for (let i = 0; i < n; i++) { d.setFloat32(44 + i * 8, fn(i / sr, 0), true); d.setFloat32(48 + i * 8, fn(i / sr, 1), true); }
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  };
  window.track = (id, album, no, url, duration, more = {}) => ({ id, source: 'local', title: id, artists: ['A'], album, albumId: album, no, url, duration, ...more });
  window.nap = (ms) => new Promise((r) => setTimeout(r, ms));
  window.until = async (f, ms = 15000) => { const t = performance.now(); while (!f()) { if (performance.now() - t > ms) throw new Error('waited too long: ' + f); await nap(10); } };
  window.recorder = async () => {
    const ctx = dev.ambience.audio(); await dev.ambience.awake();
    const code = `registerProcessor('tape', class extends AudioWorkletProcessor { process(i) { const c = i[0]; this.port.postMessage([currentFrame, c[0] ? c[0].slice() : new Float32Array(128), c[1] ? c[1].slice() : new Float32Array(128)]); return true; } })`;
    if (!window.taped) { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); window.taped = true; }
    const node = new AudioWorkletNode(ctx, 'tape', { outputChannelCount: [2] }), parts = []; node.port.onmessage = (e) => parts.push(e.data); dev.ambience.output().connect(node); // the last stage before the ceiling, at half level
    await nap(120); parts.length = 0; // the first blocks come before the wire is in place
    return { rate: ctx.sampleRate, stop: () => { dev.ambience.output().disconnect(node); const f0 = parts[0][0], n = parts.at(-1)[0] - f0 + 128, lost = n / 128 - parts.length, l = new Float32Array(n).fill(NaN), r = new Float32Array(n).fill(NaN); /* blocks the tape missed stay NaN: neither sound nor silence */ for (const [f, a, b] of parts) { l.set(a, f - f0); r.set(b, f - f0); } return { l, r, lost, from: f0 / ctx.sampleRate, rate: ctx.sampleRate }; } };
  };
};
export async function openApp(query = 'mock&noscene&view=library', init = []) {
  const port = await new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }), cache = path.join(os.tmpdir(), `vite-cabin-t${process.pid}`);
  const server = await createServer({ root: fileURLToPath(new URL('../..', import.meta.url)), logLevel: 'error', cacheDir: cache, server: { port, strictPort: true, hmr: false, watch: null } }); await server.listen();
  const browser = await chromium.launch({ executablePath: chrome(), headless: true, args: ['--headless=new', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(); const errors = []; let closing = false;
  page.on('crash', () => { errors.push('the page crashed'); console.log('PAGE CRASHED'); }); browser.on('disconnected', () => { if (!closing) { errors.push('the browser went away'); console.log('BROWSER WENT AWAY', new Date().toISOString()); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGE ERROR', e.stack?.slice(0, 600)); }); page.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('#')) console.log('page:', m.text().slice(0, 300)); });
  await page.addInitScript(tap); for (const f of init) await page.addInitScript(f);
  const load = async (q = query) => { await page.goto(`http://127.0.0.1:${port}/?${q}`); await page.waitForFunction(() => window.dev, null, { timeout: 60_000 }); };
  await load();
  return { page, errors, load, close: async () => { closing = true; await browser.close(); await server.close(); fs.rmSync(cache, { recursive: true, force: true }); } };
}
export function report() { let bad = 0; return { check(name, ok, note = '') { if (!ok) bad++; console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${note ? '  ' + note : ''}`); }, done() { console.log(bad ? `${bad} failed` : 'all fine'); process.exitCode = bad ? 1 : 0; } }; }
