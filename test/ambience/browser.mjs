// The room and the vinyl stage in a real browser, measured on samples:  node test/ambience/browser.mjs [part of a name]
import { openApp, report } from '../player/page.mjs';
const only = process.argv[2] ?? '', { check, done } = report(), app = await openApp(), { page } = app;
const run = async (name, fn, arg) => { if (!name.includes(only)) return null; const r = await page.evaluate(fn, arg).catch((e) => ({ crash: e.message })); if (r?.crash) { check(name, false, r.crash.slice(0, 600)); return null; } return r; };

const clean = await run('vinyl at zero', async () => {
  const sr = 48000, n = sr * 2, src = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }); let s = 5; for (const c of [0, 1]) { const d = src.getChannelData(c); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 2147483647 * 2 - 1; } }
  const off = new OfflineAudioContext(2, n, sr), v = dev.ambience.createVinyl(off, async () => {}), b = new AudioBufferSourceNode(off, { buffer: src }); b.connect(v.input); v.output.connect(off.destination); v.run(true); b.start(); const out = await off.startRendering(); let differ = 0; for (const c of [0, 1]) { const x = src.getChannelData(c), y = out.getChannelData(c); for (let i = 0; i < n; i++) if (x[i] !== y[i]) differ++; }
  // and again after the record was worn for a while: the worn path must be gone, not just quiet
  const ctx = dev.ambience.audio(); dev.ambience.hold('effect'); await dev.ambience.awake(); const w = dev.ambience.createVinyl(ctx, async () => {}), l = new AudioBufferSourceNode(ctx, { buffer: src, loop: true }); l.connect(w.input); l.start(); w.run(true); w.set(1); await nap(400); w.set(0); await nap(1100);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('t', class extends AudioWorkletProcessor { process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } })"], { type: 'text/javascript' }))); const t = new AudioWorkletNode(ctx, 't'), got = []; t.port.onmessage = (e) => got.push(e.data); w.output.connect(t); await nap(500); l.stop(); w.output.disconnect(t);
  const block = got[60], x = src.getChannelData(0); let same = false; for (let p = 0; p + 128 < n && !same; p++) { if (x[p] !== block[0]) continue; same = true; for (let i = 1; i < 128; i++) if (x[p + i] !== block[i]) { same = false; break; } } dev.ambience.letGo('effect'); return { differ, same, rate: ctx.sampleRate };
});
if (clean) check('vinyl at zero changes no sample, also after use', clean.differ === 0 && clean.same, JSON.stringify(clean));

const worn = await run('vinyl at one', async () => {
  const sr = 48000, sec = 8, off = new OfflineAudioContext(1, sr * sec, sr), v = dev.ambience.createVinyl(off, async () => {}), o = new OscillatorNode(off, { frequency: 3000 }), g = new GainNode(off, { gain: 0.3 }); o.connect(g).connect(v.input); v.output.connect(off.destination); v.set(1); v.run(true); o.start(); const y = (await off.startRendering()).getChannelData(0);
  const w = 480, ph = []; for (let i = sr; i + w <= y.length; i += w) { let s = 0, c = 0; for (let j = 0; j < w; j++) { const a = 2 * Math.PI * 3000 * (i + j) / sr; s += y[i + j] * Math.cos(a); c += y[i + j] * Math.sin(a); } ph.push(Math.atan2(s, c)); }
  let max = 0; for (let k = 1; k < ph.length; k++) { let d = ph[k] - ph[k - 1]; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); max = Math.max(max, Math.abs(d / (2 * Math.PI * w / sr) / 3000)); }
  const gain = async (hz) => { const q = new OfflineAudioContext(1, sr, sr), k = dev.ambience.createVinyl(q, async () => {}), z = new OscillatorNode(q, { frequency: hz }), a = new GainNode(q, { gain: 0.1 }); z.connect(a).connect(k.input); k.output.connect(q.destination); k.set(1); z.start(); const r = (await q.startRendering()).getChannelData(0).slice(sr / 2); return 20 * Math.log10(Math.sqrt(r.reduce((e, x) => e + x * x, 0) / r.length) / (0.1 / Math.SQRT2)); };
  return { wowPercent: +(max * 100).toFixed(3), at1k: +(await gain(1000)).toFixed(2), at12k: +(await gain(12000)).toFixed(1) };
});
const drag = await run('vinyl slider', async () => { // a steady tone: any click or dropped block shows as a step
  const ctx = dev.ambience.audio(); dev.ambience.hold('effect'); await dev.ambience.awake(); const v = dev.ambience.createVinyl(ctx, async () => {}), o = new OscillatorNode(ctx, { frequency: 200 }), g = new GainNode(ctx, { gain: 0.5 }); o.connect(g).connect(v.input); o.start(); v.run(true);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('u', class extends AudioWorkletProcessor { constructor() { super(); this.last = 0; this.step = 0; this.top = 0; this.zero = 0; this.port.onmessage = () => { this.port.postMessage([this.step, this.top, this.zero]); this.step = this.top = this.zero = 0; }; } process(i) { const c = i[0][0]; if (!c) return true; let all = 0; for (const x of c) { this.step = Math.max(this.step, Math.abs(x - this.last)); this.top = Math.max(this.top, Math.abs(x)); all += Math.abs(x); this.last = x; } if (!all) this.zero++; return true; } })"], { type: 'text/javascript' })));
  const u = new AudioWorkletNode(ctx, 'u'), ask = () => new Promise((r) => { u.port.onmessage = (e) => r(e.data); u.port.postMessage(0); }); v.output.connect(u); await nap(300); await ask(); await nap(400); const calm = await ask();
  let k = 0; const end = performance.now() + 9000; while (performance.now() < end) { for (let i = 0; i < 5; i++) v.set(0.02 + 0.98 * Math.abs(Math.sin(++k / 90))); await nap(2); } const moved = await ask(); for (let i = 0; i < 8; i++) { v.set(i % 2); await nap(150); } const jumps = await ask(); v.set(0); o.stop(); v.output.disconnect(u); dev.ambience.letGo('effect');
  return { changes: k, silent: moved[2] + jumps[2], step: +(moved[0] / calm[0]).toFixed(2), top: +(moved[1] / calm[1]).toFixed(2), jumpStep: +(jumps[0] / calm[0]).toFixed(2), jumpTop: +(jumps[1] / calm[1]).toFixed(2) };
});
if (drag) check('vinyl slider: no click, no dropped block in thousands of moves', drag.silent === 0 && drag.step < 1.4 && drag.top < 1.25 && drag.jumpStep < 1.4 && drag.jumpTop < 1.25, JSON.stringify(drag));
if (worn) check('vinyl at one: wow below 0.3 %, same loudness, rounder top', worn.wowPercent > 0.1 && worn.wowPercent < 0.3 && Math.abs(worn.at1k) < 1 && worn.at12k < -5 && worn.at12k > -25, JSON.stringify(worn));

/** An ordinary step (or one far too small to hear, in layers that rest between calls), and a change of level the sound itself makes all the time.
 *  Layers of separate events (rain on the sill, a gull) have silence between them: there an event may begin at the seam like anywhere else. */
// The recordings are always the same and are held to a tight line. The sounds built in code are drawn anew each time, a bird may call right at the seam: there the seam has to be no larger than what happens within the loop.
const seamless = (s) => s.low && (s.step <= 1.5 || s.stepDb < -80) && s.seamJump <= (!s.recording ? s.largestJump * 1.1 + 1.5 : s.usualJump > 12 ? s.largestJump + 1 : Math.max(3, s.usualJump * 1.2));
const cutoff = await run('interrupted moves', async () => { // the sound ends in the middle of a move: the next one must still come out at the level that was asked for
  const { Fader } = await import('/src/ambience/fader.ts'), A = dev.ambience, ctx = A.audio(), out = {}; A.hold('music'); await A.awake();
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('m', class extends AudioWorkletProcessor { constructor() { super(); this.x = 0; this.port.onmessage = () => this.port.postMessage(this.x); } process(i) { const c = i[0][0]; if (c) this.x = c[127]; return true; } })"], { type: 'text/javascript' })));
  const read = (v) => new Promise((r) => { v.port.onmessage = (e) => r(e.data); v.port.postMessage(0); }), tone = (to) => { const c = new ConstantSourceNode(ctx, { offset: 0.5 }); c.connect(to); c.start(); return c; };
  for (const [name, end, ms] of [['stopped', (c) => c.stop(), 10], ['disconnected', (c) => { c.stop(); c.disconnect(); }, 10], ['halfway', (c) => setTimeout(() => { c.stop(); c.disconnect(); }, 20), 90]]) {
    let wrong = 0; for (let k = 0; k < 20; k++) { const f = new Fader(ctx, 0), g = new GainNode(ctx), v = new AudioWorkletNode(ctx, 'm'); g.connect(f.node).connect(v); let c = tone(g); await nap(40); f.to(1, ms / 1000); end(c); await nap(ms + 30); A.hold('music'); c = tone(g); await nap(60); if (Math.abs(await read(v) - 0.5) > 1e-6) wrong++; c.stop(); f.node.disconnect(); } out[name] = wrong;
  }
  // and the change itself must not bulge
  let hi = 0, lo = 9; const w = new AnalyserNode(ctx, { fftSize: 2048 }), buf = new Float32Array(2048); lastStage.connect(w); const c = tone(A.output()); await nap(80); for (let k = 0; k < 60; k++) { A[k % 2 ? 'letGo' : 'hold']('effect'); await nap(25); w.getFloatTimeDomainData(buf); for (const x of buf) { hi = Math.max(hi, x); lo = Math.min(lo, x); } } c.stop(); A.letGo('effect'); lastStage.disconnect(w); A.letGo('music'); out.range = [+lo.toFixed(4), +hi.toFixed(4)]; return out;
});
if (cutoff) check('a move cut short by silence still arrives, and the last stage changes over evenly', cutoff.stopped === 0 && cutoff.disconnected === 0 && cutoff.halfway === 0 && cutoff.range[0] > 0.49 && cutoff.range[1] < 0.51, JSON.stringify(cutoff));

// The first sound of a session ends just as the last stage goes back to letting music through. Until something else has sounded nothing keeps the stage awake, so each case needs a page of its own.
for (const first of ['effect', 'room sound']) if (`music after the first ${first}`.includes(only)) {
  await app.load(); const r = await run(`music after the first ${first}`, async (first) => {
    const A = dev.ambience, ctx = A.audio(); A.ambience.set({ effects: 0.6, master: 0.7, muted: false, levels: {} }); await ctx.resume();
    if (first === 'effect') { A.effect('switch'); await nap(700); } else { A.setSound('rain', 0.6); await nap(3000); A.setSound('rain', 0); await nap(1000); }
    A.hold('music'); const c = new ConstantSourceNode(ctx, { offset: 0.5 }), w = new AnalyserNode(ctx), buf = new Float32Array(w.fftSize); c.connect(A.output()); lastStage.connect(w); c.start(); await nap(250); w.getFloatTimeDomainData(buf); c.stop(); lastStage.disconnect(w); A.letGo('music'); return buf.at(-1);
  }, first);
  if (r !== null) check(`music after the first ${first} of a session comes out at its own level`, r === 0.5, `${r} for 0.5`);
}

const card = await run('last stage', async () => {
  const A = dev.ambience, ctx = A.audio(), sr = ctx.sampleRate, n = sr; A.hold('music'); await A.awake(); await nap(100);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('v', class extends AudioWorkletProcessor { process(i) { if (i[0][0]) this.port.postMessage(i[0][0].slice()); return true; } })"], { type: 'text/javascript' })));
  const through = async (level) => { const b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * level; const s = new AudioBufferSourceNode(ctx, { buffer: b, loop: true }), v = new AudioWorkletNode(ctx, 'v'), got = []; v.port.onmessage = (e) => got.push(e.data); s.connect(A.output()); lastStage.connect(v); s.start(); await nap(500); s.stop(); lastStage.disconnect(v); s.disconnect();
    const block = got[80]; let best = 9, top = 0; for (const g of got) for (const x of g) top = Math.max(top, Math.abs(x)); for (let p = 0; p + 128 < n; p++) { let e = 0; for (let i = 0; i < 128 && e < best; i++) e = Math.max(e, Math.abs(Math.max(-0.94, Math.min(0.94, d[p + i])) - Math.max(-0.94, Math.min(0.94, block[i])))); best = Math.min(best, e); } return { error: best, top }; };
  const alone = await through(1), hot = await through(1.6); A.hold('room'); await nap(100); const quiet = await through(0.9), loud = await through(1.8); A.letGo('room'); await nap(100); const again = await through(0.9); A.letGo('music'); return { alone: alone.error, untouched: hot.top, quiet: quiet.error, ceiling: loud.top, again: again.error };
});
if (card) check('music alone reaches the card unchanged, a full room meets the ceiling', card.alone === 0 && card.again === 0 && card.untouched > 1.5 && card.quiet < 1e-6 && card.ceiling <= 1, JSON.stringify(card));

const ids = ['rain', 'storm', 'wind', 'waves', 'fire', 'crickets', 'birds', 'cafe', 'train'];
const measure = async (ids) => {
  const { loops } = await import('/src/ambience/render.ts'), { loudness } = await import('/src/ambience/dsp.ts'), out = [];
  for (const id of ids) { let k = 0; await loops(id, (s, recording) => { const b = s.buffer, sr = b.sampleRate, n = b.length, w = Math.round(sr * 0.05), ch = [0, b.numberOfChannels - 1].map((c) => b.getChannelData(c));
    const at = (p) => { let e = 0; for (const c of ch) for (let i = 0; i < w; i++) e += c[(((p + i) % n) + n) % n] ** 2; return 10 * Math.log10(e / w / 2 + 1e-12); }, all = []; for (let p = 0; p + w < n; p += w) all.push(at(p)); const sorted = [...all].sort((a, b) => a - b), jumps = all.slice(1).map((v, i) => Math.abs(v - all[i])).sort((a, b) => a - b);
    const near = Array.from({ length: 12 }, (_, i) => at((i - 6) * w)), seamJump = Math.max(...near.slice(1).map((v, i) => Math.abs(v - near[i]))), steps = []; for (let i = 1; i < 40000; i++) steps.push(Math.abs(ch[0][i] - ch[0][i - 1])); steps.sort((a, b) => a - b);
    out.push({ id: `${id}.${k++}`, recording, sec: +b.duration.toFixed(1), mb: +(n * b.numberOfChannels * 4 / 1e6).toFixed(0), lufs: +loudness([ch[0], ch[1]], sr).toFixed(1), seamJump: +seamJump.toFixed(1), usualJump: +jumps[Math.floor(jumps.length * 0.99)].toFixed(1), largestJump: +jumps.at(-1).toFixed(1), step: +(Math.abs(ch[0][0] - ch[0][n - 1]) / steps[Math.floor(steps.length * 0.999)]).toFixed(2), stepDb: Math.round(20 * Math.log10(Math.abs(ch[0][0] - ch[0][n - 1]) + 1e-12)), low: near.every((v) => v >= sorted[0] - 1) }); }); }
  return out;
};
const seams = await run('loop seams', measure, ids);
if (seams) for (const s of seams) check(`loop seam ${s.id}`, seamless(s), JSON.stringify(s));

const mixer = await run('mixer', async () => {
  const { a } = dev, A = dev.ambience, res = {}; A.ambience.set({ master: 1, muted: false, levels: {} }); await A.awake(); A.setSound('rain', 1); await until(() => A.audio().state === 'running'); await nap(4500);
  const rms = (l, r, from, to) => { let e = 0, n = 0; for (let i = from | 0; i < Math.min(to | 0, l.length); i++) if (!Number.isNaN(l[i])) { e += l[i] ** 2 + r[i] ** 2; n += 2; } return 10 * Math.log10(e / n + 1e-14) + 6.02; };
  let rec = await recorder(); await nap(1500); let t = rec.stop(); res.full = +rms(t.l, t.r, 0, 1e9).toFixed(1); res.peak = +(2 * t.l.reduce((m, v) => Math.max(m, Math.abs(v) || 0), 0)).toFixed(2);
  rec = await recorder(); A.setSound('rain', 0); await nap(1100); t = rec.stop(); const q = t.rate / 10, env = []; for (let i = 0; i + q < t.l.length; i += q) env.push(Math.round(rms(t.l, t.r, i, i + q))); res.out = env.join(' ');
  A.setSound('rain', 1); await nap(1200); rec = await recorder(); A.ambience.set({ muted: true }); await nap(900); t = rec.stop(); res.muted = Math.round(rms(t.l, t.r, t.l.length - 4800, 1e9)); A.ambience.set({ muted: false }); await nap(1200);
  // a hand dragging the slider: the level moves smoothly between neighbours
  A.setSound('rain', 0); A.setSound('wind', 1); await nap(3500); const step = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]) || 0); return m; };
  rec = await recorder(); await nap(3000); const calm = step(rec.stop().l); rec = await recorder(); for (let i = 0; i < 60; i++) { A.setSound('wind', 0.5 + 0.5 * Math.sin(i / 6)); await nap(16); } await nap(900); res.drag = +(step(rec.stop().l) / calm).toFixed(2); A.setSound('wind', 0); A.setSound('rain', 1); await nap(900);
  for (let i = 0; i < 20; i++) A.setSound('waves', i % 2 ? 1 : 0); A.setSound('waves', 0); A.setSound('rain', 0); await nap(900); rec = await recorder(); await nap(300); t = rec.stop(); res.after = Math.round(rms(t.l, t.r, 0, 1e9)); res.levels = A.ambience.get().levels; return res;
});
if (mixer) check('mixer: full level, fade out, mute, drag, silence', mixer.full > -26 && mixer.full < -14 && mixer.peak < 1.6 && mixer.muted < -90 && mixer.after < -90 && mixer.drag < 1.6 && Object.keys(mixer.levels).length === 0, JSON.stringify(mixer));

const shots = await run('effects', async () => { const A = dev.ambience, out = {}; A.ambience.set({ effects: 0.6, muted: false }); A.hold('room'); await A.awake(); for (const id of ['needle', 'lift', 'switch', 'chime', 'purr', 'page', 'cup']) { const rec = await recorder(); A.effect(id); await nap(700); const { l } = rec.stop(); out[id] = +(2 * l.reduce((m, v) => Math.max(m, Math.abs(v) || 0), 0)).toFixed(2); await nap(id === 'purr' || id === 'chime' ? 4500 : 600); } A.ambience.set({ effects: 0 }); const rec = await recorder(); A.effect('cup'); await nap(300); out.off = rec.stop().l.reduce((m, v) => Math.max(m, Math.abs(v) || 0), 0); A.ambience.set({ effects: 0.6 }); A.letGo('room'); return out; });
if (shots) check('every small sound is heard and none is loud', Object.entries(shots).every(([k, v]) => (k === 'off' ? v === 0 : v > 0.03 && v < 0.6)), JSON.stringify(shots));
check('no page errors', app.errors.length === 0, app.errors.join(' | ').slice(0, 300));

if ('built sounds without recordings'.includes(only)) {
  await page.route('**/sounds/index.json', (r) => r.fulfill({ status: 404, body: '' })); await app.load(); const b = await run('built sounds without recordings', measure, ids);
  if (b) { check('without recordings all nine are built in code', new Set(b.map((x) => x.id.split('.')[0])).size === 9 && b.every((x) => !x.recording), `${b.length} layers`); for (const s of b) check(`built seam ${s.id}`, seamless(s), JSON.stringify(s)); }
}
await app.close(); done();
