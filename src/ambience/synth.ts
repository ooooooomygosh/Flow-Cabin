// The room sounds, built from what makes them: drops, gusts, breaking waves, cracking wood, wings and wheels.
// A sound is a few loops of different lengths, so the whole only repeats after hours.
import { bell, between, buf, drift, high1, low1, mix, noise, octaves, pair, put, ring, room, scale, settle, shape, soften, strike, svf, uneven, wide, type Buf, type Random, type Stereo } from './dsp.ts';
import type { EffectId, SoundId } from './index.ts';

export interface Layer { sec: number; make(n: number, sr: number, r: Random): Stereo }
const each = (r: Random, perSecond: number, n: number, sr: number, fn: (at: number) => void) => { const c = Math.round((perSecond * n) / sr); for (let i = 0; i < c; i++) fn(r() * n); };
const both = (o: Stereo, fn: (x: Buf, side: 0 | 1) => Buf): Stereo => [fn(o[0], 0), fn(o[1], 1)];
const add = (o: Stereo, x: Stereo, g = 1): Stereo => { mix(o[0], x[0], g); mix(o[1], x[1], g); return o; };

/* rain */
/** Thousands of tiny grains instead of plain hiss: this is what keeps rain from sounding like a frying pan. */
function drizzle(o: Stereo, r: Random, sr: number, perSecond: number, lo: number, hi: number, decay: number, swell: (at: number) => number): void {
  const n = o[0].length;
  each(r, perSecond, n, sr, (at) => put(o, strike(octaves(r, lo, hi), decay * between(r, 0.6, 1.5), 0.0008, r, sr), at, 0.12 * uneven(r, 0.7) * swell(at / n), between(r, -0.85, 0.85), sr));
}
const rain: Layer[] = [
  { sec: 23, make(n, sr, r) { // the even fall outside, heard through glass
    const s = drift(23, 0.18, r), o = wide(n, r, 0.45, (x) => svf(high1(low1(x, 850, sr), 190, sr), 'low', 4800, 0.6, sr));
    both(o, (x) => shape(x, (t) => 0.5 + 0.24 * s(t))); drizzle(o, r, sr, 520, 800, 3900, 0.0026, (t) => 0.62 + 0.42 * s(t));
    return settle(o, -27, sr);
  } },
  { sec: 37, make(n, sr, r) { // single drops on the pane, a few of them large
    const o = pair(n), s = drift(37, 0.22, r);
    each(r, 24, n, sr, (at) => { if (r() > 0.45 + 0.55 * s(at / n)) return; const size = uneven(r, 0.75), pan = between(r, -0.8, 0.8); put(o, strike(octaves(r, 900, 2600) / Math.sqrt(size), 0.005 * size ** 0.4, 0.001, r, sr), at, 0.2 * size, pan, sr); put(o, strike(octaves(r, 170, 380), 0.02, 0.002, r, sr), at, 0.22 * size, pan, sr); });
    both(o, (x) => low1(x, 4200, sr)); room(o, 0.5, 0.45, 2600, 0.16, sr);
    return settle(soften(o, 0.5, 0.95), -35, sr, 0.5);
  } },
  { sec: 53, make(n, sr, r) { // water gathering on the ledge and letting go
    const o = pair(n); let t = 0.7;
    while (t < 52) { const pan = r() < 0.6 ? 0.42 : -0.5, f = octaves(r, 420, 760), a = between(r, 0.5, 1); put(o, strike(f, 0.026, 0.002, r, sr), t * sr, 0.5 * a, pan, sr); put(o, ring(f * between(r, 1.7, 2.2), 0.018, sr, 0.22, 0.002), (t + 0.012) * sr, 0.13 * a, pan, sr); t += between(r, 0.9, 1.4) * (r() < 0.25 ? 2.4 : 1) * (r() < 0.12 ? 0.3 : 1); }
    both(o, (x) => low1(x, 3000, sr)); room(o, 0.6, 0.6, 2200, 0.3, sr);
    return settle(o, -42, sr, 0.35);
  } },
];
const storm: Layer[] = [
  { sec: 29, make(n, sr, r) { // the wall of water, leaning with the wind
    const s = drift(29, 0.13, r), f = drift(29, 0.35, r), o = wide(n, r, 0.35, (x) => svf(high1(low1(x, 900, sr), 110, sr), 'low', (t) => 3600 + 2200 * s(t), 0.55, sr));
    both(o, (x) => shape(x, (t) => 0.62 + 0.55 * s(t) + 0.14 * f(t))); drizzle(o, r, sr, 1300, 650, 4000, 0.0028, (t) => 0.55 + 0.6 * s(t));
    return settle(o, -22, sr);
  } },
  { sec: 41, make(n, sr, r) { // drumming on the roof
    const s = drift(41, 0.16, r), o = pair(n);
    each(r, 85, n, sr, (at) => put(o, strike(octaves(r, 95, 330), between(r, 0.018, 0.045), 0.003, r, sr), at, 0.3 * uneven(r, 0.55) * (0.55 + 0.6 * s(at / n)), between(r, -0.8, 0.8), sr));
    add(o, wide(n, r, 0.5, (x) => high1(svf(x, 'low', 210, 0.6, sr), 45, sr)), 0.5); room(o, 0.7, 0.8, 900, 0.22, sr);
    return settle(o, -28, sr, 0.6);
  } },
  { sec: 31, make(n, sr, r) { // the gutter
    const o = pair(n), s = drift(31, 0.5, r);
    each(r, 26, n, sr, (at) => put(o, ring(octaves(r, 380, 1150), between(r, 0.012, 0.034), sr, between(r, 0.08, 0.3), 0.003), at, 0.16 * uneven(r, 0.5) * (0.5 + s(at / n)), 0.55 + 0.2 * bell(r) * 0.5, sr));
    both(o, (x) => low1(x, 2200, sr)); room(o, 0.6, 0.6, 1800, 0.35, sr);
    return settle(o, -37, sr, 0.4);
  } },
];

/* wind */
/** Long lulls and leaning gusts: two slow movements multiplied, with a quicker tremble on top. */
const gusts = (sec: number, r: Random) => { const a = drift(sec, 0.075, r), b = drift(sec, 0.19, r), c = drift(sec, 0.9, r); return (t: number) => Math.min(1, (0.25 + 0.75 * a(t)) * (0.35 + 0.65 * b(t)) * (0.86 + 0.28 * c(t)) * 1.25); };
function blow(sec: number, shared: number, lufs: number, whistle: number): Layer {
  return { sec, make(n, sr, r) {
    const g = gusts(sec, r), skew = 0.9 / sec, lag = (t: number, s: 0 | 1) => g(t - (s ? skew : 0)); // a gust crosses the room from left to right
    const o = wide(n, r, shared, (x, s) => shape(high1(svf(low1(x, 420, sr), 'low', (t) => 160 + 620 * lag(t, s) ** 1.3, 0.75, sr), 55, sr), (t) => 0.22 + 1.5 * lag(t, s) ** 1.6));
    if (whistle) { // the gap under the window: two notes that slide with the gust and never quite settle
      const w = drift(sec, 0.3, r), one = (hz: number, pan: number, amt: number) => { const x = shape(svf(svf(noise(n, r), 'band', (t) => hz * (0.82 + 0.34 * g(t) + 0.05 * w(t)), 11, sr), 'band', (t) => hz * (0.82 + 0.34 * g(t) + 0.05 * w(t)), 5, sr), (t) => Math.max(0, g(t) - 0.34) ** 1.7 * amt); mix(o[0], x, 1 - pan); mix(o[1], x, pan); };
      one(430, 0.35, whistle); one(655, 0.68, whistle * 0.5);
    }
    const leaf = wide(n, r, 0.2, (x, s) => shape(svf(high1(x, 1500, sr), 'low', 3300, 0.6, sr), (t) => lag(t, s) ** 2.6 * 0.05)); // dry leaves, only when it blows
    return settle(add(o, leaf), lufs, sr);
  } };
}
const wind: Layer[] = [blow(43, 0.5, -25, 3.2), blow(61, 0.35, -28, 0)];

/* waves */
function surf(sec: number, count: number, lufs: number, side: number): Layer {
  return { sec, make(n, sr, r) {
    const o = pair(n), gap = sec / count;
    for (let i = 0; i < count; i++) {
      const top = (i + 0.5 + between(r, -0.17, 0.17)) * gap, size = between(r, 0.6, 1), rise = between(r, 3, 4.4), fall = between(r, 1.7, 2.5), wash = between(r, 3, 4.4), len = Math.min(sec * 0.95, rise + wash * 2.6), m = Math.round(len * sr), pan = side + between(r, -0.2, 0.2), from = pan - 0.22, to = pan + 0.22;
      const same = noise(m, r), water = () => { const x = noise(m, r); for (let j = 0; j < m; j++) x[j] = x[j] * 0.85 + same[j] * 0.53; return x; };
      for (let s = 0; s < 2; s++) { // each ear gets mostly its own water, the same swell
        const lean = (t: number) => { const p = Math.max(-0.8, Math.min(0.8, from + (to - from) * t)); return s ? Math.sqrt((1 + p) / 2) : Math.sqrt((1 - p) / 2); };
        const age = (t: number) => t * len - rise, edge = (t: number) => Math.min(1, t * 12, (1 - t) * 5);
        const swell = (t: number) => { const a = age(t); return a < 0 ? Math.max(0, 1 + a / rise) ** 2.4 : Math.exp(-a / fall); };
        const body = shape(svf(svf(low1(water(), 500, sr), 'low', (t) => { const a = age(t); return a < 0 ? 170 + 1500 * Math.max(0, 1 + a / rise) ** 3 : 420 + 1250 * Math.exp(-a / 1.6); }, 0.6, sr, 0), 'high', 48, 0.7, sr, 0), (t) => swell(t) * lean(t) * edge(t));
        const foam = shape(svf(high1(water(), 900, sr), 'low', (t) => 1500 + 2500 * Math.exp(-Math.max(0, age(t)) / 2.4), 0.55, sr, 0), (t) => { const a = age(t); return 0.1 * lean(t) * edge(t) * (a < -0.5 ? 0 : a < 0.5 ? (a + 0.5) ** 1.5 : Math.exp(-(a - 0.5) / wash)); });
        const out = o[s], at = Math.round((top - rise) * sr); for (let j = 0; j < m; j++) out[(((at + j) % n) + n) % n] += (body[j] * 2.2 + foam[j]) * size;
      }
    }
    return settle(o, lufs, sr);
  } };
}
const waves: Layer[] = [
  { sec: 31, make(n, sr, r) { const s = drift(31, 0.12, r), o = wide(n, r, 0.4, (x) => high1(svf(low1(x, 260, sr), 'low', (t) => 380 + 260 * s(t), 0.6, sr), 42, sr)); return settle(both(o, (x) => shape(x, (t) => 0.7 + 0.5 * s(t))), -32, sr); } },
  surf(59, 5, -24, -0.12), surf(47, 3, -29, 0.3),
];

/* fire */
const fire: Layer[] = [
  { sec: 27, make(n, sr, r) { // the breath of the flames
    const slow = drift(27, 0.3, r), quick = drift(27, 5.5, r), lick = drift(27, 2.1, r);
    const o = wide(n, r, 0.55, (x) => high1(svf(low1(x, 150, sr), 'low', (t) => 190 + 170 * lick(t), 0.7, sr), 38, sr)); both(o, (x) => shape(x, (t) => 0.55 + 0.4 * slow(t) + 0.55 * quick(t) * lick(t)));
    const air = wide(n, r, 0.4, (x) => svf(high1(low1(x, 800, sr), 350, sr), 'low', 1900, 0.6, sr)); both(air, (x) => shape(x, (t) => 0.4 + 0.5 * slow(t) + 0.3 * lick(t)));
    return settle(add(o, air, 0.2), -30, sr);
  } },
  { sec: 41, make(n, sr, r) { // wood giving way: cracks come in families, one sets off the next
    const o = pair(n); let t = 0;
    while (t < 41) {
      t += -Math.log(1 - r() * 0.98) * 0.62; const pan = between(r, -0.55, 0.55), kin = r() < 0.4 ? Math.floor(between(r, 2, 8)) : 1; let at = t;
      for (let i = 0; i < kin; i++) { const a = 0.3 * uneven(r, 0.8) * (i ? 0.6 : 1), hz = octaves(r, 650, 2500); put(o, strike(hz, between(r, 0.0018, 0.006), 0.0009, r, sr), at * sr, Math.min(1.3, a), pan + between(r, -0.1, 0.1), sr); if (a > 0.34) put(o, strike(octaves(r, 150, 420), 0.016, 0.002, r, sr), at * sr, a * 0.9, pan, sr); at += between(r, 0.012, 0.13); }
    }
    both(o, (x) => low1(x, 4600, sr)); room(o, 0.45, 0.5, 2400, 0.2, sr);
    return settle(soften(o, 0.35, 0.8), -32, sr, 0.5);
  } },
  { sec: 33, make(n, sr, r) { // embers: a fine glassy ticking that comes and goes
    const o = pair(n), s = drift(33, 0.35, r);
    each(r, 34, n, sr, (at) => { const v = s(at / n); if (r() < v * v) put(o, strike(octaves(r, 1700, 4200), between(r, 0.0012, 0.003), 0.0006, r, sr), at, 0.1 * uneven(r, 0.6), between(r, -0.4, 0.4), sr); });
    both(o, (x) => low1(x, 4200, sr)); return settle(room(o, 0.35, 0.4, 2600, 0.18, sr), -45, sr, 0.3);
  } },
];

/* night insects */
interface Singer { hz: number; pan: number; far: number; pulses: number; pulse: number; every: number; /** Chirps per second, 0 for a steady trill. */ rate: number; song: [number, number]; rest: [number, number] }
function chorus(sec: number, singers: Singer[], lufs: number): Layer {
  return { sec, make(n, sr, r) {
    const o = pair(n), away = pair(n);
    for (const s of singers) {
      const turn = r() * n; let t = between(r, 0, s.rest[1]); const last = sec - s.rest[0] * 0.6;
      while (t < last) {
        const end = Math.min(last, t + between(r, ...s.song)), begin = t; const tempo = between(r, 0.93, 1.07);
        while (t < end) { // a phrase warms up, holds, and thins out again
          const p = (t - begin) / (end - begin), lift = Math.min(1, p * 6 + 0.25, (1 - p) * 5 + 0.3), hz = s.hz * (1 + 0.006 * bell(r)); const k = s.rate ? s.pulses + (r() < 0.14 ? 1 : 0) - (r() < 0.14 ? 1 : 0) : s.pulses;
          for (let i = 0; i < k; i++) { const m = Math.ceil(s.pulse * sr), w = (Math.PI * 2 * hz * (1 - 0.012 * i)) / sr, g = 0.3 * lift * (s.rate ? 0.62 + (0.38 * (i + 1)) / k : 1); const x = tone; for (let j = 0; j < m; j++) { const e = Math.sin((Math.PI * j) / m); x[j] = (Math.sin(w * j) + 0.06 * Math.sin(2 * w * j)) * e * e; } put(s.far > 0.5 ? away : o, x.subarray(0, m), turn + (t + (i * s.every) / tempo) * sr, g * (1 - 0.6 * s.far), s.pan, sr); }
          t += s.rate ? (1 / (s.rate * tempo)) * (1 + 0.05 * bell(r)) : (k * s.every) / tempo;
        }
        t += between(r, ...s.rest);
      }
    }
    both(away, (x) => low1(x, 2600, sr)); room(away, 1.1, 1.5, 2600, 0.5, sr); room(o, 0.8, 1.2, 3000, 0.16, sr); add(o, away);
    return settle(o, lufs, sr, 0.35);
  } };
}
const tone = buf(8192);
const crickets: Layer[] = [
  { sec: 37, make(n, sr, r) { const s = drift(37, 0.09, r), o = wide(n, r, 0.35, (x) => high1(svf(low1(x, 260, sr), 'low', 620, 0.6, sr), 70, sr)); return settle(both(o, (x) => shape(x, (t) => 0.55 + 0.7 * s(t))), -43, sr); } },
  chorus(47, [
    { hz: 3650, pan: -0.42, far: 0.1, pulses: 3, pulse: 0.017, every: 0.034, rate: 1.75, song: [6, 15], rest: [3, 8] },
    { hz: 3920, pan: 0.5, far: 0.35, pulses: 4, pulse: 0.014, every: 0.029, rate: 2.2, song: [4, 11], rest: [4, 11] },
  ], -43),
  chorus(61, [
    { hz: 2720, pan: 0.15, far: 0.8, pulses: 14, pulse: 0.017, every: 0.025, rate: 0, song: [9, 20], rest: [4, 10] },
    { hz: 2980, pan: -0.7, far: 0.75, pulses: 12, pulse: 0.015, every: 0.023, rate: 0, song: [7, 15], rest: [6, 14] },
    { hz: 3420, pan: 0.75, far: 0.7, pulses: 3, pulse: 0.018, every: 0.037, rate: 1.4, song: [8, 18], rest: [3, 9] },
  ], -46),
];

/* birds */
/** One whistled note: pitch follows the points, with the light breathiness of a small throat. */
function whistle(sr: number, sec: number, pts: [number, number][], loud = 1, flutter = 0, rate = 0): Buf {
  const n = Math.ceil(sec * sr), x = buf(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n; let k = 0; while (k < pts.length - 2 && t > pts[k + 1][0]) k++;
    const [t0, f0] = pts[k], [t1, f1] = pts[k + 1], u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), s = u * u * (3 - 2 * u), hz = (f0 + (f1 - f0) * s) * (1 + flutter * Math.sin((Math.PI * 2 * rate * i) / sr));
    ph += (Math.PI * 2 * hz) / sr; const e = Math.min(1, i / (0.012 * sr), (n - i) / (0.02 * sr)), v = e * e * (3 - 2 * e) * (0.75 + 0.25 * Math.sin(Math.PI * t)); x[i] = (Math.sin(ph) + 0.09 * Math.sin(2 * ph) + 0.03 * Math.sin(3 * ph)) * v * loud;
  }
  return x;
}
type Song = (r: Random, sr: number, sing: (x: Buf, after: number) => void) => void;
const thrush: Song = (r, sr, sing) => { // slow, fluted, never the same phrase twice
  const scaleOf = [1480, 1660, 1870, 1980, 2230, 2500, 2780]; let t = 0;
  for (let i = 0, k = Math.floor(between(r, 3, 6)); i < k; i++) { const a = scaleOf[Math.floor(r() * 7)], b = scaleOf[Math.floor(r() * 7)], d = between(r, 0.13, 0.34), v = between(r, 0.6, 1); sing(r() < 0.3 ? whistle(sr, d, [[0, a], [0.35, a], [0.6, b], [1, b * 0.98]], v) : whistle(sr, d, [[0, a * 0.97], [0.3, a], [1, a * between(r, 0.93, 1.05)]], v, 0.004, 28), t); t += d + between(r, 0.04, 0.16); }
  if (r() < 0.6) { const f = between(r, 2700, 3300); for (let i = 0; i < 5; i++) { sing(whistle(sr, 0.045, [[0, f * 1.12], [1, f * 0.9]], 0.32), t); t += 0.06; } } // a small scratchy ending, sung quietly
};
const tit: Song = (r, sr, sing) => { const hi = between(r, 3500, 3800), lo = hi * between(r, 0.76, 0.8), k = Math.floor(between(r, 3, 6)), sp = between(r, 0.92, 1.08); for (let i = 0; i < k; i++) { sing(whistle(sr, 0.11 * sp, [[0, hi * 0.98], [0.4, hi], [1, hi * 0.97]], 0.6), i * 0.34 * sp); sing(whistle(sr, 0.15 * sp, [[0, lo * 1.03], [0.4, lo], [1, lo * 0.99]], 0.8), (i * 0.34 + 0.15) * sp); } };
const warbler: Song = (r, sr, sing) => { let t = 0, f = between(r, 3700, 4100); const k = Math.floor(between(r, 9, 14)); for (let i = 0; i < k; i++) { const d = 0.075 + i * 0.004; sing(whistle(sr, d, [[0, f * 0.94], [0.35, f * 1.05], [1, f * 0.82]], 0.35 + 0.4 * Math.sin((Math.PI * (i + 1)) / (k + 1))), t); f *= 0.965; t += d + 0.035; } };
const cuckoo: Song = (r, sr, sing) => { const k = Math.floor(between(r, 2, 5)), f = 655 * between(r, 0.98, 1.02); for (let i = 0; i < k; i++) { sing(whistle(sr, 0.17, [[0, f * 0.97], [0.3, f], [1, f * 0.985]], 0.8), i * 1.28); sing(whistle(sr, 0.3, [[0, f * 0.84], [0.2, f * 0.815], [1, f * 0.8]], 1), i * 1.28 + 0.34); } };
function flock(sec: number, cast: { song: Song; every: number; pan: number; far: number; gain: number }[], lufs: number): Layer {
  return { sec, make(n, sr, r) {
    const near = pair(n), far = pair(n);
    for (const b of cast) { const turn = r() * n; let t = between(r, 0.1, 0.6) * b.every; while (t < sec - 6) { const pan = b.pan + between(r, -0.08, 0.08), g = b.gain * between(r, 0.65, 1); b.song(r, sr, (x, after) => put(b.far > 0.5 ? far : near, x, turn + (t + after) * sr, 0.25 * g, pan, sr)); t += b.every * between(r, 0.6, 1.5); } }
    room(near, 1.3, 1.7, 3200, 0.3, sr); both(far, (x) => low1(x, 2200, sr)); room(far, 1.8, 2.2, 2200, 0.9, sr); add(near, far);
    return settle(both(near, (x) => low1(x, 6500, sr)), lufs, sr, 0.4);
  } };
}
const birds: Layer[] = [
  { sec: 29, make(n, sr, r) { const s = drift(29, 0.14, r), o = wide(n, r, 0.3, (x) => high1(svf(low1(x, 300, sr), 'low', (t) => 600 + 500 * s(t), 0.6, sr), 80, sr)); return settle(both(o, (x) => shape(x, (t) => 0.5 + 0.7 * s(t))), -40, sr); } },
  flock(67, [{ song: thrush, every: 8, pan: -0.4, far: 0.2, gain: 1 }, { song: cuckoo, every: 44, pan: 0.7, far: 0.9, gain: 0.6 }], -36),
  flock(83, [{ song: tit, every: 17, pan: 0.5, far: 0.3, gain: 0.55 }, { song: warbler, every: 23, pan: -0.72, far: 0.6, gain: 0.6 }, { song: thrush, every: 21, pan: 0.2, far: 0.85, gain: 0.8 }], -39),
];

/* café */
const VOWELS: [number, number, number][] = [[730, 1090, 2440], [530, 1840, 2480], [390, 1990, 2550], [570, 840, 2410], [440, 1020, 2240], [300, 870, 2240], [490, 1350, 1690], [660, 1720, 2410]];
/** Someone talking across the room: pitch, syllables and vowels of speech, but no words. */
function talker(n: number, sr: number, r: Random): Buf {
  const x = buf(n), base = r() < 0.5 ? between(r, 98, 138) : between(r, 172, 228), pace = between(r, 3.8, 5.2), size = between(r, 0.86, 1.1) * (base > 160 ? 1.08 : 1), sec = n / sr;
  const f = [500, 1500, 2500], to = [500, 1500, 2500], width = [90, 120, 190], level = [1, 0.75, 0.42], y1 = [0, 0, 0], y2 = [0, 0, 0], a1 = [0, 0, 0], a2 = [0, 0, 0], a0 = [0, 0, 0];
  const turn = Math.floor(r() * n); let t = between(r, 0, 2), ph = 0, before = 0; // everyone pauses somewhere else, so the ring has no silent spot
  while (t < sec - 1) {
    const end = Math.min(sec - 0.3, t + between(r, 1.1, 3.6)), begin = t, loud = between(r, 0.6, 1);
    while (t < end) {
      const d = (1 / pace) * between(r, 0.7, 1.45), v = VOWELS[Math.floor(r() * 8)], open = between(r, 0.66, 0.92), a = loud * between(r, 0.45, 1), sigh = r() < 0.4 ? between(r, 0.05, 0.12) : 0, pitch = base * (1.12 - 0.24 * ((t - begin) / (end - begin)) + 0.07 * bell(r)), at = Math.round(t * sr), m = Math.min(n - at, Math.round(d * sr));
      for (let k = 0; k < 3; k++) to[k] = v[k] * size;
      for (let i = 0; i < m; i++) {
        if ((i & 31) === 0) for (let k = 0; k < 3; k++) { f[k] += (to[k] - f[k]) * 0.06; const c = Math.exp((-Math.PI * width[k]) / sr), w = (Math.PI * 2 * f[k]) / sr; a1[k] = 2 * c * Math.cos(w); a2[k] = -c * c; a0[k] = (1 - c) * Math.sqrt(1 - 2 * c * Math.cos(2 * w) + c * c); } // the mouth moves, it does not jump
        const u = i / m, e = u < open ? Math.sin((Math.PI * u) / open) ** 0.6 : 0; ph += (pitch * (1 + 0.06 * Math.sin(Math.PI * u))) / sr; if (ph >= 1) ph -= 1;
        const flow = ph < 0.42 ? 0.5 - 0.5 * Math.cos((Math.PI * ph) / 0.42) : ph < 0.58 ? Math.cos((Math.PI * (ph - 0.42)) / 0.32) : 0, s = (flow - before) * 6 * e * a + (r() - 0.5) * (u > open - 0.1 ? sigh : 0.02) * a; before = flow;
        let out = 0; for (let k = 0; k < 3; k++) { const y = a0[k] * s + a1[k] * y1[k] + a2[k] * y2[k]; y2[k] = y1[k]; y1[k] = y; out += y * level[k] * (k === 1 ? -1 : 1); }
        x[(turn + at + i) % n] += out;
      }
      t += d;
    }
    t += r() < 0.35 ? between(r, 2.5, 7) : between(r, 0.25, 0.9);
  }
  return x;
}
/** Voices hold nothing above 4 kHz here, so they are made at a third of the rate and drawn back up. */
function crowd(sec: number, people: number, lufs: number, dark: number): Layer {
  return { sec, make(n, sr, r) {
    const down = 3, m = Math.ceil(n / down), rate = sr / down, o = pair(m);
    for (let i = 0; i < people; i++) put(o, svf(talker(m, rate, r), 'low', between(r, dark * 0.75, dark * 1.3), 0.6, rate), 0, between(r, 0.35, 1), ((i + 0.5) / people) * 1.7 - 0.85, rate);
    both(o, (x) => high1(x, 140, rate)); room(o, 1.1, 1.3, 1800, 0.6, rate);
    const up = (x: Buf) => { const y = buf(n); for (let i = 0; i < n; i++) { const p = (i * m) / n, j = Math.floor(p), f = p - j; y[i] = x[j] * (1 - f) + x[(j + 1) % m] * f; } return svf(low1(y, 3600, sr), 'low', 3400, 0.6, sr); };
    return settle([up(o[0]), up(o[1])], lufs, sr, 0.5);
  } };
}
/** Glazed clay: a handful of partials that die at different speeds. */
function clay(o: Stereo, at: number, hz: number, gain: number, pan: number, sr: number): void { const parts: [number, number, number][] = [[1, 0.075, 1], [1.62, 0.05, 0.55], [2.41, 0.032, 0.32], [3.3, 0.02, 0.14]]; for (const [k, d, a] of parts) put(o, ring(hz * k, d, sr, 0, 0.0015), at, gain * a, pan, sr); }
const cafe: Layer[] = [
  crowd(43, 11, -27, 1900), crowd(59, 7, -31, 1200),
  { sec: 71, make(n, sr, r) { // cups, spoons, a chair, and the hum of the room
    const o = pair(n); let t = 1.2;
    while (t < 69) { const pan = between(r, -0.75, 0.75), hz = octaves(r, 1250, 2300), g = 0.1 * uneven(r, 0.45), k = r() < 0.35 ? 3 : r() < 0.6 ? 2 : 1; for (let i = 0; i < k; i++) clay(o, (t + i * between(r, 0.07, 0.2)) * sr, hz * between(r, 0.97, 1.03), g * (1 - i * 0.22), pan, sr); if (r() < 0.22) put(o, strike(octaves(r, 110, 230), 0.05, 0.006, r, sr), (t + 0.4) * sr, 0.35, -pan, sr); t += between(r, 1.6, 6.2); }
    both(o, (x) => low1(x, 2800, sr)); room(o, 1.1, 1.3, 2200, 0.7, sr); add(o, wide(n, r, 0.5, (x) => high1(svf(low1(x, 180, sr), 'low', 480, 0.6, sr), 55, sr)), 0.1);
    return settle(o, -40, sr, 0.35);
  } },
];

/* train */
const JOINT = 1.36; // 25 m of rail at an easy 66 km/h
const train: Layer[] = [
  { sec: 29, make(n, sr, r) { // rolling
    const s = drift(29, 0.2, r), q = drift(29, 1.3, r), o = wide(n, r, 0.6, (x) => high1(svf(low1(x, 120, sr), 'low', (t) => 210 + 110 * s(t), 0.7, sr), 34, sr)); both(o, (x) => shape(x, (t) => 0.72 + 0.32 * s(t) + 0.2 * q(t)));
    const air = wide(n, r, 0.45, (x) => svf(high1(low1(x, 700, sr), 240, sr), 'low', (t) => 1100 + 500 * s(t), 0.6, sr));
    return settle(add(o, air, 0.3), -26, sr);
  } },
  { sec: JOINT * 32, make(n, sr, r) { // the wheels under us cross a joint, then those of the next carriage
    const o = pair(n), hit = (t: number, a: number, pan: number) => { const at = (t + 0.004 * bell(r)) * sr, g = a * between(r, 0.8, 1.12), f = between(r, 0.96, 1.04); put(o, ring(66 * f, 0.075, sr, -0.12, 0.004), at, 0.46 * g, pan * 0.4, sr); put(o, strike(205 * f, 0.034, 0.006, r, sr), at, 0.9 * g, pan, sr); put(o, strike(560 * f, 0.02, 0.003, r, sr), at, 0.36 * g, pan, sr); put(o, ring(1130 * f, 0.03, sr, 0, 0.002), at, 0.018 * g, pan, sr); };
    for (let i = 0; i < 32; i++) { const t = i * JOINT + 0.2; hit(t, 1, -0.25); hit(t + 0.136, 0.86, -0.2); hit(t + 0.4, 0.42, 0.35); hit(t + 0.536, 0.36, 0.38); }
    both(o, (x) => low1(x, 1700, sr)); room(o, 0.5, 0.7, 900, 0.22, sr);
    return settle(o, -28, sr, 0.6);
  } },
  { sec: 53, make(n, sr, r) { // the carriage itself: a sway, a soft creak now and then
    const s = drift(53, 0.27, r), o = wide(n, r, 0.3, (x, side) => shape(svf(low1(x, 300, sr), 'band', (t) => 230 + 70 * s(t + side * 0.01), 1.1, sr), (t) => 0.3 + 0.8 * s(t + side * 0.01)));
    for (let t = 4; t < 50; t += between(r, 6, 13)) { const f = between(r, 210, 330), k = Math.floor(between(r, 5, 11)), pan = between(r, -0.6, 0.6); for (let i = 0; i < k; i++) put(o, strike(f * (1 + i * 0.012), 0.014, 0.002, r, sr), (t + i * between(r, 0.035, 0.05)) * sr, 0.09 * Math.sin((Math.PI * (i + 1)) / (k + 1)), pan, sr); }
    return settle(room(o, 0.5, 0.7, 1200, 0.2, sr), -36, sr, 0.4);
  } },
];
export const SOUND_LAYERS: Record<SoundId, Layer[]> = { rain, storm, wind, waves, fire, crickets, birds, cafe, train };

/* record surface: played under the music by the vinyl stage */
export const SURFACE: Layer[] = [
  { sec: 19, make(n, sr, r) { const o = wide(n, r, 0.3, (x) => svf(high1(low1(x, 1500, sr), 260, sr), 'low', 5200, 0.6, sr)); add(o, wide(n, r, 0.7, (x) => high1(svf(x, 'low', 70, 0.7, sr), 22, sr)), 0.5); return settle(o, -46, sr); } },
  { sec: 60 / (100 / 3) * 13, make(n, sr, r) { // thirteen turns: dust everywhere, and one faint scratch that comes round
    const o = pair(n), turn = 1.8, s = drift(turn * 13, 0.4, r);
    each(r, 11, n, sr, (at) => { if (r() < 0.25 + 0.75 * s(at / n)) put(o, strike(octaves(r, 1100, 3600), between(r, 0.0006, 0.0018), 0.0004, r, sr), at, 0.12 * uneven(r, 0.75), between(r, -0.5, 0.5), sr); });
    for (let i = 0; i < 13; i++) if (r() < 0.8) { const a = between(r, 0.3, 0.6); put(o, strike(1500, 0.0015, 0.0006, r, sr), (i * turn + 0.62) * sr, a, 0.2, sr); put(o, strike(240, 0.008, 0.001, r, sr), (i * turn + 0.62) * sr, a * 0.4, 0.2, sr); }
    return settle(soften(both(o, (x) => low1(x, 5000, sr)), 0.3, 0.7), -50, sr, 0.1);
  } },
];

/* one-shots */
export interface Shot { sec: number; make(n: number, sr: number, r: Random): Stereo }
/** Shots are not rings: silence at both ends, and a fixed peak instead of a loudness. */
function shot(sec: number, top: number, fill: (o: Stereo, sr: number, r: Random) => void): Shot {
  return { sec, make(n, sr, r) {
    const o = pair(n); fill(o, sr, r); let p = 1e-9; for (const c of o) for (const v of c) p = Math.max(p, Math.abs(v)); scale(o, top / p);
    return both(o, (x) => { const m = Math.round(0.06 * sr); for (let i = 0; i < m; i++) x[n - 1 - i] *= i / m; for (let i = 0; i < 48; i++) x[i] *= i / 48; return x; });
  } };
}
export const SHOTS: Record<EffectId, Shot> = {
  needle: shot(1.9, 0.34, (o, sr, r) => {
    put(o, ring(58, 0.055, sr, -0.2, 0.004), 0.03 * sr, 1, 0, sr); put(o, strike(210, 0.02, 0.004, r, sr), 0.03 * sr, 0.55, 0.05, sr); put(o, strike(1500, 0.002, 0.001, r, sr), 0.032 * sr, 0.3, 0.05, sr); put(o, ring(74, 0.035, sr, -0.2, 0.004), 0.135 * sr, 0.35, 0, sr);
    for (let i = 0; i < 26; i++) { const t = 0.06 + r() ** 1.6 * 1.55; put(o, strike(octaves(r, 1100, 3200), 0.0012, 0.0005, r, sr), t * sr, 0.22 * uneven(r, 0.6) * (1 - t / 1.9), between(r, -0.4, 0.4), sr); }
    const n = o[0].length, groove = wide(n, r, 0.3, (x) => svf(high1(low1(x, 1500, sr), 260, sr), 'low', 4200, 0.6, sr, 0)); both(groove, (x) => shape(x, (t) => Math.min(1, Math.max(0, t - 0.02) * 9) * (1 - t) ** 1.4)); add(o, groove, 0.12);
  }),
  lift: shot(0.5, 0.2, (o, sr, r) => { put(o, strike(1250, 0.003, 0.001, r, sr), 0.01 * sr, 0.55, 0.05, sr); put(o, strike(330, 0.014, 0.002, r, sr), 0.012 * sr, 0.8, 0, sr); put(o, ring(92, 0.03, sr, 0.1, 0.004), 0.012 * sr, 0.5, 0, sr); put(o, strike(620, 0.008, 0.002, r, sr), 0.17 * sr, 0.3, 0.1, sr); room(o, 0.25, 0.35, 2200, 0.2, sr); }),
  switch: shot(0.4, 0.3, (o, sr, r) => { for (const [t, g, k] of [[0.008, 0.7, 1.12], [0.052, 1, 1]] as const) { put(o, strike(1180 * k, 0.0042, 0.0008, r, sr), t * sr, 0.6 * g, 0.1, sr); put(o, strike(2350 * k, 0.0022, 0.0006, r, sr), t * sr, 0.28 * g, 0.12, sr); put(o, strike(245 * k, 0.013, 0.002, r, sr), t * sr, 0.75 * g, 0.05, sr); } both(o, (x) => low1(x, 4800, sr)); room(o, 0.3, 0.4, 2400, 0.22, sr); }),
  chime: shot(4.2, 0.3, (o, sr) => {
    const note = (hz: number, at: number, g: number, pan: number) => { for (const [k, d, a] of [[1, 0.85, 1], [1.003, 0.8, 0.2], [2.01, 0.42, 0.16], [2.76, 0.2, 0.09], [5.4, 0.06, 0.025]] as const) put(o, ring(hz * k, d, sr, 0, 0.007), at * sr, g * a, pan + (k === 1.003 ? 0.3 : 0), sr); };
    note(440, 0.02, 1, -0.15); note(659.26, 0.5, 0.82, 0.15); room(o, 1.6, 1.2, 2600, 0.24, sr);
  }),
  purr: shot(5.6, 0.26, (o, sr, r) => {
    const n = o[0].length, sec = n / sr, part = (t: number) => { const p = ((t * sec) % 2.75) / 2.75; return p < 0.56 ? { v: Math.sin((Math.PI * p) / 0.56) ** 0.55, out: true } : { v: 0.62 * Math.sin((Math.PI * (p - 0.56)) / 0.44) ** 0.6, out: false }; };
    let ph = 0; const x = buf(n); // breath in, breath out, each made of soft beats about twenty-five times a second
    for (let i = 0; i < n; i++) { const { v, out } = part(i / n), before = ph; ph += ((out ? 24.5 : 27.5) * (1 + 0.02 * Math.sin(i / (sr * 0.21)))) / sr; if (Math.floor(ph) !== Math.floor(before) && v > 0.05) { const g = v * between(r, 0.8, 1.1), j = Math.round(between(r, 0, 0.002) * sr); const b = strike(between(r, 82, 112), 0.011, 0.005, r, sr); for (let k = 0; k < b.length && i + j + k < n; k++) x[i + j + k] += b[k] * g; const c = strike(between(r, 240, 420), 0.0065, 0.004, r, sr); for (let k = 0; k < c.length && i + j + k < n; k++) x[i + j + k] += c[k] * g * 0.62; } }
    put(o, x, 0, 1, 0, sr); const air = wide(n, r, 0.6, (y) => svf(high1(low1(y, 500, sr), 180, sr), 'low', 900, 0.6, sr, 0)); both(air, (y) => shape(y, (t) => part(t).v * Math.min(1, t * 14, (1 - t) * 14))); add(o, air, 0.05); both(o, (y) => shape(low1(y, 1500, sr), (t) => Math.min(1, t * 14, (1 - t) * 10)));
  }),
  page: shot(0.95, 0.2, (o, sr, r) => {
    const n = o[0].length, rough = drift(0.95, 42, r), sweep = (t: number) => (t < 0.62 ? Math.sin((Math.PI * t) / 0.62) ** 1.6 : 0), x = wide(n, r, 0.5, (y) => shape(svf(svf(y, 'band', (t) => 1100 + 2300 * Math.sin(Math.PI * Math.min(1, t / 0.7)), 0.8, sr, 0), 'low', 3700, 0.6, sr, 0), (t) => sweep(t) * (0.35 + 0.9 * rough(t)))); add(o, x);
    for (let i = 0; i < 16; i++) put(o, strike(octaves(r, 900, 2800), 0.002, 0.001, r, sr), between(r, 0.08, 0.55) * sr, 0.12 * uneven(r, 0.5), between(r, -0.3, 0.3), sr); put(o, strike(260, 0.016, 0.004, r, sr), 0.63 * sr, 0.5, 0.15, sr); room(o, 0.3, 0.4, 2600, 0.15, sr);
  }),
  // Far away: no crack, only the long rolling behind the hills. A dozen swells, the first the strongest, and the higher ones die first.
  thunder: shot(9, 0.38, (o, sr, r) => {
    const n = o[0].length, sec = n / sr, swells = Array.from({ length: 12 }, (_, i) => ({ at: i ? between(r, 0.25, 5.2) : 0.12, up: between(r, 0.09, 0.4), down: between(r, 0.4, 1.3), g: i ? between(r, 0.18, 0.7) : 1 })), roll = (t: number) => { let v = 0; for (const s of swells) { const u = t * sec - s.at; if (u > 0) v += s.g * (1 - Math.exp(-u / s.up)) * Math.exp(-u / s.down); } return v * Math.min(1, (1 - t) * 3); };
    add(o, wide(n, r, 0.55, (x) => shape(svf(high1(x, 28, sr), 'low', (t) => 70 + 240 * Math.exp(-t * 5), 0.7, sr, 0), roll))); add(o, wide(n, r, 0.4, (x) => shape(svf(high1(x, 120, sr), 'low', (t) => 240 + 520 * Math.exp(-t * 9), 0.6, sr, 0), (t) => roll(t) * Math.exp(-t * 6))), 0.5); room(o, 2.2, 1.6, 700, 0.35, sr);
  }),
};
