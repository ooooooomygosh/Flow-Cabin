// Real decks, measured on captured samples:  node test/player/browser.mjs [part of a name]
import { openApp, report } from './page.mjs';
const only = process.argv[2] ?? '', { check, done } = report(), app = await openApp(), { page } = app;
const run = async (name, fn, arg) => { if (!name.includes(only)) return null; const r = await page.evaluate(fn, arg).catch((e) => ({ crash: e.message })); if (r?.crash) { check(name, false, r.crash.replace(/<launching>[\s\S]*?(?=\n<launched>|\n\[pid)/, "").slice(0, 1500)); return null; } await page.evaluate(() => { dev.player.pause(); dev.player.setSleep(null); }); return r; };
await page.evaluate(() => { dev.settings.settings.set({ ritual: false, level: false }); dev.player.setVolume(1); });

/* One stretch of noise cut in two files. Where the tape stands in the noise, before and after the cut, gives the gap to a sample; a sine would only tell it modulo its period. */
const joins = await run('gapless', async () => {
  const out = [], sr = 48000, cut = Math.round(3.1 * sr), x = new Float32Array(9 * sr); let s = 7, y = 0; for (let i = 0; i < x.length; i++) { s = (s * 16807) % 2147483647; y += 0.35 * (s / 2147483647 - 0.5 - y); x[i] = y; }
  if (dev.ambience.audio().sampleRate !== sr) throw new Error('this check needs a 48 kHz context');
  const locate = (tape, at, lo, hi) => { let best = -2, where = 0, e = 0; const n = 2048; for (let i = 0; i < n; i++) e += tape[at + i] ** 2; for (let p = lo; p < hi; p++) { let c = 0, f = 0; for (let i = 0; i < n; i += 4) { c += tape[at + i] * x[p + i]; f += x[p + i] ** 2; } const q = c / Math.sqrt((e / 4) * f + 1e-12); if (q > best) { best = q; where = p; } } return [where, best]; };
  for (const jank of [0, 0, 0, 0, 0, 0, 140, 140, 140, 140]) {
    const a = wav(3.1, (t) => x[Math.round(t * sr)], sr), b = wav(5.8, (t) => x[cut + Math.round(t * sr)], sr), id = Math.random().toString(36).slice(2, 6);
    await dev.player.playTracks([track('a' + id, 'x', 1, a, 3.1), track('b' + id, 'x', 2, b, 5.8)], 0); await until(() => dev.player.position() > 1.2); const rec = await recorder();
    if (jank) { await until(() => dev.player.position() > 2.55); for (let i = 0; i < 4; i++) { const t = performance.now(); while (performance.now() - t < jank); await nap(1); } }
    await until(() => dev.player.player.get().index === 1 && dev.player.position() > 0.5); const { l, lost } = rec.stop();
    let from = 2000, to = l.length - 6000; while (l.slice(from, from + 2048).some(Number.isNaN)) from += 500; while (l.slice(to, to + 2048).some(Number.isNaN)) to -= 500;
    const [pa, qa] = locate(l, from, sr, cut - 2048), [pb, qb] = locate(l, to, cut, cut + 1.5 * sr); let quiet = 0, run = 0, step = 0, usual = 0;
    for (let i = 1; i < l.length; i++) { if (Math.abs(l[i]) < 1e-4) { run++; quiet = Math.max(quiet, run); } else run = 0; const d = Math.abs(l[i] - l[i - 1]); if (d > step) step = d; } for (let i = 1; i < x.length; i++) usual = Math.max(usual, Math.abs(x[i] - x[i - 1]) / 2);
    out.push({ jank, gapMs: +(((to - from) - (pb - pa)) / 48).toFixed(2), silentMs: +(quiet / 48).toFixed(2), step: +(step / usual).toFixed(2), sure: +Math.min(qa, qb).toFixed(3), lost });
  }
  return out;
});
if (joins) for (const j of joins) check(`gapless${j.jank ? ' with a busy page' : ''}`, j.sure > 0.95 && Math.abs(j.gapMs) < 30 && j.silentMs < 30 && j.step < 1.6, JSON.stringify(j));

const cross = await run('crossfade', async () => {
  let s = 1; const n = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6; dev.settings.settings.set({ crossfade: 2 });
  await dev.player.playTracks([track('p', 'p', 1, wav(9, n), 9), track('q', 'q', 1, wav(9, n), 9)], 0); await nap(200); dev.player.seek(5); await until(() => dev.player.position() > 5.4); const rec = await recorder(); await until(() => dev.player.player.get().index === 1, 20000); const mid = sounding(); await until(() => dev.player.position() > 3); const after = sounding(), { l, rate } = rec.stop();
  const w = rate / 10, rms = []; for (let i = 0; i + w < l.length; i += w) { let e = 0, k = 0; for (let j = i; j < i + w; j++) if (!Number.isNaN(l[j])) { e += l[j] ** 2; k++; } rms.push(10 * Math.log10(e / k)); } const ref = rms.slice(0, 5).reduce((a, b) => a + b) / 5; dev.settings.settings.set({ crossfade: 4 });
  return { mid, after, min: Math.min(...rms) - ref, max: Math.max(...rms) - ref, pos: dev.player.position() };
});
if (cross) check('crossfade keeps its energy', cross.min > -0.8 && cross.max < 0.8 && cross.mid === 2 && cross.after === 1, JSON.stringify(cross));

const quick = await run('quick next', async () => {
  const list = Array.from({ length: 24 }, (_, i) => track('n' + i, 'r' + i, 1, wav(20, (t) => 0.2 * Math.sin(2 * Math.PI * (200 + i * 40) * t)), 20)); await dev.player.playTracks(list, 0); await until(() => dev.player.position() > 0.5);
  for (let i = 0; i < 10; i++) { dev.player.next(); await nap(30); } const shown = dev.player.player.get().index; await nap(900); const one = sounding(), rec = await recorder(); await nap(400); const { l, rate } = rec.stop(); const power = (hz) => { let s = 0, c = 0; for (let j = 0; j < l.length; j++) if (!Number.isNaN(l[j])) { s += l[j] * Math.sin(2 * Math.PI * hz * j / rate); c += l[j] * Math.cos(2 * Math.PI * hz * j / rate); } return Math.hypot(s, c) / l.length; };
  const p = list.map((_, i) => power(200 + i * 40)), top = p.indexOf(Math.max(...p)), rest = Math.max(...p.filter((_, i) => i !== top)) / p[top]; for (let i = 0; i < 10; i++) dev.player.next(); await nap(1100); return { shown, top, rest: +rest.toFixed(4), one, burst: dev.player.player.get().index, oneB: sounding(), pos: dev.player.position(), loading: dev.player.player.get().loading };
});
if (quick) check('ten quick next', quick.shown === 10 && quick.top === 10 && quick.one === 1 && quick.rest < 0.02 && quick.burst === 20 && quick.oneB === 1 && quick.pos > 0.2, JSON.stringify(quick));

const soft = await run('pause and seek without clicks', async () => {
  const hz = 100, amp = 0.8, one = track('s', 's', 1, wav(30, (t) => amp * Math.sin(2 * Math.PI * hz * t)), 30); await dev.player.playTracks([one], 0); await until(() => dev.player.position() > 1); const res = {}, natural = 0.5 * amp * 2 * Math.PI * hz / dev.ambience.audio().sampleRate;
  const jump = (l) => { let m = 0; for (let i = 1; i < l.length; i++) m = Math.max(m, Math.abs(l[i] - l[i - 1]) || 0); return +(m / natural).toFixed(2); };
  let rec = await recorder(); await nap(200); const p0 = dev.player.position(); dev.player.pause(); await nap(400); const p1 = dev.player.position(); dev.player.play(); await nap(500); let t = rec.stop(); res.pause = jump(t.l); res.drift = +(p1 - p0).toFixed(3); const w = 480, env = []; for (let i = 0; i + w < t.l.length; i += w) env.push(Math.max(...t.l.slice(i, i + w).map((v) => v || 0))); res.envelope = env.map((v) => Math.round(v / 0.4 * 100)).join(' ');
  rec = await recorder(); await nap(100); dev.player.seek(12.3); const told = dev.player.position(); await nap(350); dev.player.seek(20); dev.player.seek(21); dev.player.seek(22); await nap(500); t = rec.stop(); res.seek = jump(t.l); res.told = told; res.at = +dev.player.position().toFixed(2);
  rec = await recorder(); await nap(50); for (let i = 0; i < 6; i++) { dev.player.toggle(); await nap(45); } await nap(300); t = rec.stop(); res.toggles = jump(t.l); res.playing = dev.player.player.get().playing; res.one = sounding(); return res;
});
if (soft) check('pause, seek and toggles without clicks', soft.pause < 1.4 && soft.seek < 1.6 && soft.toggles < 1.6 && soft.playing && soft.one === 1 && soft.at > 22 && soft.at < 22.7 && soft.told === 12.3, JSON.stringify(soft));

const level = await run('levels', async () => {
  const kick = track('k', 'k', 1, wav(12, (t) => { const b = t % 0.5; return 0.7 * Math.sin(2 * Math.PI * (52 * b + 2.5 * (1 - Math.exp(-b * 32)))) * Math.exp(-b * 10) + 0.05 * Math.sin(2 * Math.PI * 900 * t) + 0.01 * (Math.random() - 0.5); }), 12); dev.player.setVolume(0.2); await dev.player.playTracks([kick], 0); await until(() => dev.player.position() > 2);
  let beats = 0, last = 0, max = 0, cost = 0, n = 0; const end = performance.now() + 4000, first = dev.player.levels(); while (performance.now() < end) { await new Promise(requestAnimationFrame); const t = performance.now(), l = dev.player.levels(); cost += performance.now() - t; n++; if (l.beat === 1 && last < 0.9) beats++; last = l.beat; max = Math.max(max, l.low); }
  dev.player.pause(); for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); dev.player.levels(); } const l = { ...dev.player.levels() }; dev.player.setVolume(1); return { beats, max: +max.toFixed(2), same: first === dev.player.levels(), rest: Object.values(l).reduce((a, b) => a + b, 0), ms: +(cost / n).toFixed(3) };
});
if (level) check('levels follow the kick and rest at zero', level.beats >= 7 && level.beats <= 9 && level.max > 0.6 && level.same && level.rest === 0 && level.ms < 0.5, JSON.stringify(level));

const events = await run('events and heard time', async () => {
  dev.player.pause(); const seen = []; await dev.player.playTracks([track('e0', 'e0', 1, wav(2.5, (t) => 0.1 * Math.sin(900 * t)), 2.5)], 0); await nap(300); const offs = ['track:start', 'track:end'].map((k) => dev.bus.on(k, (e) => seen.push([k, e.track.id, e.seconds, e.finished]))); await dev.player.playTracks([track('e1', 'e', 1, wav(2.5, (t) => 0.1 * Math.sin(900 * t)), 2.5), track('e2', 'e', 2, wav(9, (t) => 0.1 * Math.sin(900 * t)), 9)], 0);
  await until(() => dev.player.player.get().index === 1); await nap(1000); dev.player.seek(6); await nap(600); dev.player.next(); await nap(300); offs.forEach((f) => f()); const m = navigator.mediaSession; return { seen, title: m.metadata?.title, state: m.playbackState };
});
if (events) check('track events and heard seconds', events.seen.length === 6 && events.seen[0][1] === 'e0' && events.seen[2][2] > 2.2 && events.seen[2][2] < 2.9 && events.seen[2][3] === true && events.seen[4][2] > 1.4 && events.seen[4][2] < 2 && events.seen[4][3] === false && events.title === 'e1' && events.state === 'playing', JSON.stringify(events));

const sleepy = await run('sleep timer', async () => {
  await dev.player.playTracks([track('z', 'z', 1, wav(40, (t) => 0.4 * Math.sin(2 * Math.PI * 300 * t)), 40)], 0); await until(() => dev.player.position() > 0.3); const rec = await recorder(); dev.player.setSleep(5 / 60); await until(() => !dev.player.player.get().playing, 9000); await nap(200); const { l, rate } = rec.stop(), lv = (s) => { let m = 0; for (let i = s * rate | 0; i < (s + 0.05) * rate; i++) m = Math.max(m, Math.abs(l[i]) || 0); return +(m / 0.2).toFixed(2); }; const r = { start: lv(0.1), mid: lv(2.5), late: lv(4.5), sleep: dev.player.player.get().sleep }; await nap(500); dev.player.play(); await nap(400); r.again = sounding(); return r;
});
if (sleepy) check('sleep timer fades and stops', sleepy.start > 0.9 && sleepy.mid > 0.3 && sleepy.mid < 0.7 && sleepy.late < 0.2 && sleepy.sleep === null && sleepy.again === 1, JSON.stringify(sleepy));

const broken = await run('expired address and broken file', async () => {
  const bridge = (await import('/src/bridge/index.ts')).bridge, old = bridge.music.resolve; let asked = 0; const good = wav(20, (t) => 0.1 * Math.sin(1000 * t)); bridge.music.resolve = async (t) => { if (t.id === 'x1') return { url: ++asked === 1 ? '/no/such/file.mp3' : good }; if (t.id === 'x2') return { url: URL.createObjectURL(new Blob(['not music'])) }; if (t.id === 'x3') throw Object.assign(new Error('x'), { code: 'region' }); return { url: good }; };
  const r = {}; await dev.player.playTracks([track('x1', '1', 1, '', 20, { source: 'qq' }), track('x2', '2', 1, '', 20), track('x3', '3', 1, '', 20, { source: 'netease' }), track('x4', '4', 1, '', 20)], 0); await until(() => dev.player.position() > 0.2); r.asked = asked; dev.player.next(); await until(() => dev.player.player.get().error); r.first = dev.player.player.get().error.code; await until(() => dev.player.player.get().index === 2 && dev.player.player.get().error); r.second = dev.player.player.get().error.message; await until(() => dev.player.player.get().index === 3 && dev.player.position() > 0.2); r.error = dev.player.player.get().error; r.one = sounding(); bridge.music.resolve = old; return r;
});
if (broken) check('expired address, broken file, region', broken.asked === 2 && broken.first === 'unsupported' && /地区/.test(broken.second) && broken.error === null && broken.one === 1, JSON.stringify(broken));

const rest = await run('the sound card rests', async () => { dev.player.pause(); const ctx = dev.ambience.audio(); await until(() => ctx.state === 'suspended', 40000); dev.player.play(); await nap(600); return { state: ctx.state, one: sounding(), before: dev.player.player.get().playing }; });
if (rest) check('context sleeps after 30 s of silence and wakes on play', rest.state === 'running' && rest.one === 1, JSON.stringify(rest));

const slow = await run('headphones that need three seconds', async () => {
  dev.player.pause(); const ctx = dev.ambience.audio(), wake = AudioContext.prototype.resume, toasts = [], off = dev.bus.on('toast', (t) => toasts.push(t.text)), r = {}; await ctx.suspend(); ctx.resume = () => nap(3000).then(() => wake.call(ctx));
  const one = track('h', 'h', 1, wav(30, (t) => 0.1 * Math.sin(1000 * t)), 30), t0 = performance.now(); await Promise.race([dev.player.playTracks([one], 0), nap(1500)]); let s = dev.player.player.get(); r.waiting = s.playing && s.loading; await until(() => dev.player.position() > 0.1); r.sound = Math.round(performance.now() - t0); s = dev.player.player.get(); r.on = s.playing && !s.loading; r.toasts = toasts.length;
  dev.player.pause(); await nap(300); await ctx.suspend(); ctx.resume = () => new Promise(() => {}); dev.player.play(); await until(() => toasts.length, 12000); s = dev.player.player.get(); r.told = toasts[0]; r.paused = !s.playing && !s.loading; delete ctx.resume; dev.player.play(); await nap(700); r.again = sounding() === 1 && dev.player.position() > 0.3; off(); return r;
});
if (slow) check('headphones that wake late are waited for, dead ones are mentioned', slow.waiting && slow.sound > 2900 && slow.sound < 4500 && slow.on && slow.toasts === 0 && slow.paused && /耳机/.test(slow.told) && slow.again, JSON.stringify(slow));

const clip = await run('preview from the middle', async () => {
  const bridge = (await import('/src/bridge/index.ts')).bridge, old = bridge.music.resolve, url = wav(8, (t) => 0.1 * Math.sin(1000 * t)), r = {}; bridge.music.resolve = async () => ({ url, trialSeconds: 8, trialFrom: 60 });
  await dev.player.playTracks([track('v', 'v', 1, '', 200, { source: 'netease' })], 0); await until(() => dev.player.position() > 60.5); r.start = +dev.player.position().toFixed(1); r.duration = dev.player.player.get().duration; dev.player.seek(190); r.end = dev.player.position(); await nap(500); r.goes = dev.player.position() > 63.3; dev.player.seek(66.5); await until(() => !dev.player.player.get().playing, 4000); r.stop = +dev.player.player.get().time.toFixed(1); bridge.music.resolve = old; return r;
});
if (clip) check('a preview from the middle shows the seconds of the song', clip.start < 61 && clip.duration === 200 && clip.end === 63 && clip.goes && clip.stop > 67.6 && clip.stop <= 68, JSON.stringify(clip));

const files = await run('fixtures', async () => { // real AAC files from the disk, as a listener would have them
  const list = ['a', 'b', 'c'].map((x, i) => track('f' + x, 'fix', i + 1, `/test/fixtures/audio/${x}.m4a`, undefined)); await dev.player.playTracks(list, 0); await until(() => dev.player.position() > 0.3); const d = dev.player.player.get().duration; dev.player.seek(d - 2); const rec = await recorder(); await until(() => dev.player.player.get().index === 1 && dev.player.position() > 0.4); const { l, rate } = rec.stop(); let run = 0, quiet = 0; for (const v of l) { if (Math.abs(v) < 1e-5) { run++; quiet = Math.max(quiet, run); } else run = 0; } return { duration: +d.toFixed(2), quietMs: +(quiet / rate * 1000).toFixed(1), one: sounding() };
});
if (files) check('album of real files runs on', files.quietMs < 30 && files.one === 1 && files.duration > 2, JSON.stringify(files));

if ('restore after a reload'.includes(only)) {
  const set = await page.evaluate(async () => { const list = ['a', 'b', 'c'].map((x, i) => track('r' + x, 'fix', i + 1, `/test/fixtures/audio/${x}.m4a`, undefined)); dev.player.setVolume(0.35); await dev.player.playTracks(list, 1, { kind: 'album', id: 'fix', title: 'Fix' }); await until(() => dev.player.position() > 0.3); dev.player.seek(1.5); await nap(700); const at = dev.player.position(); dev.player.pause(); await nap(900); return { at }; });
  await app.load(); const got = await page.evaluate(async () => { const s = dev.player.player.get(), r = { queue: s.queue.map((t) => t.id).join(), index: s.index, playing: s.playing, time: dev.player.position(), volume: s.volume, from: s.from?.title, quiet: sounding() }; await nap(500); r.still = sounding(); dev.settings.settings.set({ ritual: false }); dev.player.play(); await until(() => sounding() === 1); await nap(300); r.later = dev.player.position(); r.now = dev.player.player.get().playing; dev.player.pause(); return r; });
  check('restore after a reload: same track, same second, silent', got.queue === 'ra,rb,rc' && got.index === 1 && !got.playing && got.quiet === 0 && got.still === 0 && Math.abs(got.time - set.at) < 0.25 && got.later > got.time && got.later < got.time + 1 && got.volume === 0.35 && got.from === 'Fix', JSON.stringify({ ...set, ...got }));
}

check('no page errors', app.errors.length === 0, app.errors.join(' | ').slice(0, 300));
await app.close(); done();
