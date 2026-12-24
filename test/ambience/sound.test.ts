import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drift, loudness, peak, seamless, seeded, svf, type Stereo } from '../../src/ambience/dsp.ts';
import { OPEN, RATE, build, layerCount, type Recipe } from '../../src/ambience/recipes.ts';
import { SHOTS, SOUND_LAYERS } from '../../src/ambience/synth.ts';
import { ceilingCurve } from '../../src/ambience/context.ts';
import { readIndex } from '../../src/ambience/render.ts';
import { fromLevel, masterGain, revive } from '../../src/ambience/levels.ts';
import { FLUTTER, WOW, cutoff, drive, groove, lean, makeup, wowDepth } from '../../src/ambience/vinyl.ts';
import { Fader } from '../../src/ambience/fader.ts';
import type { EffectId, SoundId } from '../../src/ambience/index.ts';

const db = (v: number) => 20 * Math.log10(v + 1e-12), ids = Object.keys(SOUND_LAYERS) as SoundId[];
/** RMS of 50 ms pieces around the ring, starting a quarter second before its end. */
function pieces(o: Stereo, from: number, count: number): number[] { const n = o[0].length, w = Math.round(RATE * 0.05); return Array.from({ length: count }, (_, k) => { let e = 0; for (let i = 0; i < w; i++) { const j = (((from + k * w + i) % n) + n) % n; e += o[0][j] ** 2 + o[1][j] ** 2; } return db(Math.sqrt(e / w / 2)); }); }

for (const id of ids) test(`${id}: pleasant, wide, and without a seam`, () => {
  const layers = Array.from({ length: layerCount(id) }, (_, i) => build(id, i, 11)), n = RATE * 60, all: Stereo = [new Float32Array(n), new Float32Array(n)];
  for (const l of layers) for (const c of [0, 1]) for (let i = 0; i < n; i++) all[c][i] += l[c][i % l[c].length];
  for (const [k, l] of layers.entries()) {
    assert.ok(l.every((c) => c.every(Number.isFinite))); assert.ok(l[0].length > RATE * 18, 'long enough to forget');
    for (const c of l) { // the step over the seam is an ordinary step
      const d: number[] = []; for (let i = 1; i < 20_000; i++) d.push(Math.abs(c[c.length - i] - c[c.length - i - 1]), Math.abs(c[i] - c[i - 1])); d.sort((a, b) => a - b); assert.ok(Math.abs(c[0] - c.at(-1)!) <= d[Math.floor(d.length * 0.999)] * 1.5, `${id}.${k} steps over the seam`);
    }
    const seam = pieces(l, -5 * Math.round(RATE * 0.05), 10), ring = pieces(l, 0, Math.floor(l[0].length / (RATE * 0.05))).sort((a, b) => a - b); for (const v of seam) assert.ok(v >= ring[0] - 1 && v <= ring.at(-1)! + 0.5, `${id}.${k} level at the seam`);
  }
  const lens = layers.map((l) => l[0].length / RATE); assert.equal(new Set(lens.map((x) => x.toFixed(2))).size, lens.length, 'layers differ in length');
  assert.ok(peak(all) * 10 ** (OPEN[id] / 20) < 1.35, `peak ${peak(all)}`); // two full sounds meet the soft ceiling, one hardly does
  let ll = 0, rr = 0, lr = 0; for (let i = 0; i < n; i++) { ll += all[0][i] ** 2; rr += all[1][i] ** 2; lr += all[0][i] * all[1][i]; } const corr = lr / Math.sqrt(ll * rr); assert.ok(corr > -0.25 && corr < 0.8, `correlation ${corr}`); assert.ok(Math.abs(db(Math.sqrt(ll / rr))) < 3.5, 'balanced');
  const high = svf(all[0].slice(), 'high', 6000, 0.7, RATE), hi = high.reduce((a, v) => a + v * v, 0); const lufs = loudness(all, RATE) + OPEN[id];
  // Harshness is how loud the top is, not its share: a cricket sings at 4 kHz and has little else, yet must stay as soft up there as rain.
  assert.ok(lufs + 10 * Math.log10(hi / ll) < -33, `top at ${lufs + 10 * Math.log10(hi / ll)}`);
  assert.ok(lufs > -27 && lufs < -13, `${lufs} LUFS`);
});
test('the small sounds start and end in silence and stay small', () => { for (const id of Object.keys(SHOTS) as EffectId[]) { const s = build(id, 0, 3); assert.ok(peak(s) < 0.4 && peak(s) > 0.1, id); for (const c of s) { assert.ok(Math.abs(c[0]) < 1e-3); assert.ok(Math.abs(c.at(-1)!) < 1e-3); } } });
test('the same seed gives the same sound, another seed another', () => { const a = build('fire', 2, 5), b = build('fire', 2, 5), c = build('fire', 2, 6); assert.deepEqual(a[0].slice(0, 500), b[0].slice(0, 500)); assert.notDeepEqual(a[0].slice(0, 500), c[0].slice(0, 500)); });
test('drift returns to where it began', () => { const d = drift(20, 0.3, seeded(4)); assert.ok(Math.abs(d(0) - d(1)) < 1e-9); assert.ok(Math.abs(d(0.999999) - d(0)) < 1e-3); });
test('a recording becomes a ring of even loudness', () => {
  const r = seeded(8), n = RATE * 8, x = [new Float32Array(n), new Float32Array(n)].map((c) => c.map(() => r() - 0.5)), y = seamless(x, RATE * 2); assert.equal(y[0].length, RATE * 6); const p = pieces(y as Stereo, -20 * RATE * 0.05, 60); assert.ok(Math.max(...p) - Math.min(...p) < 1);
  const ramp = [Float32Array.from({ length: n }, (_, i) => i / n)], z = seamless(ramp, RATE); assert.ok(Math.abs(z[0][0] - z[0].at(-1)!) < 1e-3, 'end meets start');
});
test('the list of recordings is read with care', () => { assert.deepEqual(readIndex(null), {}); assert.deepEqual(readIndex({ rain: { file: 'rain.m4a', gain: 0.8 }, wind: { file: '' }, x: { file: '../../etc' }, waves: { file: 'w.ogg', gain: 'loud' }, y: 3 }), { rain: { file: 'rain.m4a', gain: 0.8 }, waves: { file: 'w.ogg', gain: 1 } }); assert.ok(('needle' satisfies Recipe) in SHOTS); });
test('ceiling: untouched below the knee, never above one', () => { const c = ceilingCurve(), n = c.length, at = (x: number) => { const p = ((x / 2 + 1) / 2) * (n - 1), i = Math.min(n - 2, Math.floor(p)); return (c[i] + (c[i + 1] - c[i]) * (p - i)) * 2; }; for (let x = -0.93; x <= 0.93; x += 0.0137) assert.ok(Math.abs(at(x) - x) < 1e-6); let last = -9; for (let x = -2; x <= 2; x += 0.01) { const y = at(x); assert.ok(y >= last && Math.abs(y) <= 1); last = y; } });
test('vinyl numbers: wow under 0.3 %, a transparent curve for quiet music, a lower top with wear', () => { assert.ok(WOW + FLUTTER < 0.003); assert.ok(wowDepth(1) < 0.001); assert.ok(cutoff(0) > 18000 && cutoff(1) > 6000 && cutoff(1) < 8000); const c = groove(), mid = (c.length - 1) / 2, through = (x: number, a: number) => { const p = ((x * drive(a) / 2 + lean(a) / 2 + 1) / 2) * (c.length - 1), i = Math.floor(p); return (c[i] + (c[i + 1] - c[i]) * (p - i)) * makeup(a); }; assert.equal(c[mid], 0);
  for (const a of [0.01, 0.3, 1]) { assert.ok(Math.abs((through(0.01, a) - through(-0.01, a)) / 0.02 - 1) < 0.01, 'quiet music keeps its level'); let last = -9; for (let x = -1.5; x <= 1.5; x += 0.01) { const y = through(x, a) - through(0, a); assert.ok(y > last && Math.abs(y) <= Math.abs(x) * 1.06 + 1e-6); last = y; } } });
test('levels and saved rooms', () => { assert.equal(fromLevel(0.5), 0.25); assert.equal(fromLevel(NaN), 0); assert.equal(masterGain(1), 1); assert.deepEqual(revive({ hand: { rain: 0.4, ghost: 1, wind: 7, fire: 'x', birds: 0 }, master: 'x', muted: 1, vinyl: 0.2 }, ids), { levels: {}, hand: { rain: 0.4, wind: 1, birds: 0 }, master: 0.7, muted: false, effects: 0.6, vinyl: 0.2 }); assert.equal(revive(null, ids).master, 0.7);
  assert.deepEqual(revive({ levels: { wind: .35, fire: .6 }, master: .5 }, ids).hand, {}, 'what an older version sounded like is let go'); });
test('a fader knows its value in the middle of any move', () => {
  const g = globalThis as Record<string, unknown>, calls: unknown[][] = [], p = new Proxy({}, { get: (_, k) => (...a: unknown[]) => calls.push([k, ...a]) }); g.GainNode = class { gain = p; }; const ctx = { currentTime: 10 } as BaseAudioContext, f = new Fader(ctx, 1);
  f.to(0, 1); assert.ok(Math.abs(f.at(10.504) - 0.5) < 1e-9); (ctx as { currentTime: number }).currentTime = 10.5; f.to(1, 0.5); assert.ok(Math.abs(f.at(10.504) - 0.5) < 1e-9);
  const u = new Fader(ctx, 2), v = new Fader(ctx, 0.5); u.glide(8, 1); v.glide(1 / 8, 1); for (let t = 10; t < 12; t += 0.1) assert.ok(Math.abs(u.at(t) * v.at(t) - 1) < 1e-9);
  assert.equal(f.at(12), 1); f.power(false, 2, 20, () => new Float32Array(2)); assert.ok(Math.abs(f.at(21) - Math.SQRT1_2) < 1e-9); assert.equal(f.at(30), 0); assert.ok(calls.length > 8); delete g.GainNode;
});
