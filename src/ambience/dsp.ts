// Small signal toolbox for building sounds in code. Everything treats a buffer as a ring: filters are run in over the end of the
// buffer before they start, events that pass the end continue at the beginning. A loop made this way has no seam at all.
export type Buf = Float32Array<ArrayBuffer>;
export type Stereo = [Buf, Buf];
export type Random = () => number;
const TAU = Math.PI * 2;

export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const between = (r: Random, a: number, b: number) => a + (b - a) * r();
/** Spread evenly over octaves. */
export const octaves = (r: Random, a: number, b: number) => a * (b / a) ** r();
export const bell = (r: Random) => (r() + r() + r() + r() - 2) * Math.sqrt(3);
/** Many small, few large: sizes of drops, cracks and crumbs. */
export const uneven = (r: Random, spread: number) => Math.exp(bell(r) * spread);
export const buf = (n: number): Buf => new Float32Array(n);
export const pair = (n: number): Stereo => [buf(n), buf(n)];
export function noise(n: number, r: Random): Buf { const o = buf(n); for (let i = 0; i < n; i++) o[i] = r() * 2 - 1; return o; }

const lead = (n: number, sec: number, sr: number) => n - Math.min(n, Math.ceil(sec * sr));
/** 6 dB per octave. */
export function low1(x: Buf, hz: number, sr: number): Buf {
  const k = 1 - Math.exp((-TAU * hz) / sr); let y = 0;
  for (let i = lead(x.length, 3 / hz, sr); i < x.length; i++) y += k * (x[i] - y);
  for (let i = 0; i < x.length; i++) x[i] = y += k * (x[i] - y);
  return x;
}
export function high1(x: Buf, hz: number, sr: number): Buf {
  const k = 1 - Math.exp((-TAU * hz) / sr); let y = 0;
  for (let i = lead(x.length, 3 / hz, sr); i < x.length; i++) y += k * (x[i] - y);
  for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); x[i] -= y; }
  return x;
}
/** 12 dB per octave with resonance. The cutoff may be a number or move over the buffer (0…1). */
export function svf(x: Buf, kind: 'low' | 'band' | 'high', hz: number | ((at: number) => number), q: number, sr: number, warm = 0.4): Buf {
  const n = x.length, fixed = typeof hz === 'number'; let a = 0, b = 0, g = 0, h = 0; const k = 1 / q;
  const tune = (i: number) => { const f = Math.max(12, Math.min(sr * 0.45, fixed ? hz : hz(i / n))); g = Math.tan((Math.PI * f) / sr); h = 1 / (1 + g * (g + k)); };
  tune(0);
  const from = lead(n, warm, sr) - n;
  for (let i = from; i < n; i++) {
    const j = i < 0 ? i + n : i; if (!fixed && (j & 31) === 0) tune(j);
    const v = x[j], v3 = v - b, v1 = h * (a + g * v3), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b;
    if (i >= 0) x[j] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : v - k * v1 - v2;
  }
  return x;
}
/** Slow random movement 0…1 that ends where it began. */
export function drift(sec: number, hz: number, r: Random): (at: number) => number {
  const n = Math.max(3, Math.round(sec * hz)), v = Array.from({ length: n }, () => r());
  return (at) => { const p = (((at % 1) + 1) % 1) * n, i = Math.floor(p), f = p - i, s = f * f * (3 - 2 * f); return v[i % n] * (1 - s) + v[(i + 1) % n] * s; };
}
export function shape(x: Buf, gain: (at: number) => number): Buf {
  const n = x.length; let g = gain(0);
  for (let i = 0; i < n; i += 64) { const next = gain((i + 64) / n), d = (next - g) / 64; for (let j = i, e = Math.min(n, i + 64); j < e; j++) { x[j] *= g; g += d; } g = next; }
  return x;
}
export function mix(to: Buf, x: Buf, gain = 1): Buf { for (let i = 0; i < to.length; i++) to[i] += x[i] * gain; return to; }
/** Noise that shares part of itself between the ears: wide, but not two separate rooms. */
export function wide(n: number, r: Random, shared: number, make: (x: Buf, side: 0 | 1) => Buf): Stereo {
  const c = noise(n, r), own = Math.sqrt(1 - shared * shared);
  const side = (s: 0 | 1) => { const x = noise(n, r); for (let i = 0; i < n; i++) x[i] = x[i] * own + c[i] * shared; return make(x, s); };
  return [side(0), side(1)];
}
/** Deep sound reaches both ears alike. Two different basses feel like pressure in headphones, so what is under `hz` is shared. */
export function ground(o: Stereo, hz: number, sr: number): Stereo {
  const l = low1(o[0].slice(), hz, sr), r = low1(o[1].slice(), hz, sr);
  for (let i = 0; i < l.length; i++) { const m = (l[i] + r[i]) * 0.62; o[0][i] += m - l[i]; o[1][i] += m - r[i]; }
  return o;
}

/** Place a short mono sound in the ring. pan −1…1 moves level, arrival time and brightness, as a head would. */
export function put(o: Stereo, x: ArrayLike<number>, at: number, gain: number, pan: number, sr: number): void {
  const n = o[0].length, a = ((pan + 1) * Math.PI) / 4, late = Math.round(Math.abs(pan) * 0.0005 * sr);
  for (let s = 0; s < 2; s++) {
    const g = gain * (s ? Math.sin(a) : Math.cos(a)), far = s ? pan < 0 : pan > 0, k = far ? 1 - 0.45 * Math.abs(pan) : 1; let y = 0, j = (Math.floor(at) + (far ? late : 0)) % n; if (j < 0) j += n;
    const out = o[s]; for (let i = 0; i < x.length; i++) { y += k * (x[i] - y); out[j] += y * g; if (++j === n) j = 0; }
  }
}
const scratch = buf(288_000);
/** A struck thing: a grain of noise or a click rings one resonance. Returns a view that is only valid until the next call. */
export function strike(hz: number, decay: number, hit: number, r: Random, sr: number): Buf {
  const n = Math.min(scratch.length, Math.ceil((decay * 7 + hit) * sr)), w = (TAU * hz) / sr, p = Math.exp(-1 / (decay * sr)), c = 2 * p * Math.cos(w), d = p * p, m = Math.max(2, Math.round(hit * sr)), norm = Math.sin(w) / Math.sqrt(m) * 1.6;
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { const e = i < m ? Math.sin((Math.PI * (i + 0.5)) / m) * (r() * 2 - 1) * norm : 0, y = e + c * a - d * b; b = a; a = y; scratch[i] = y; }
  return scratch.subarray(0, n);
}
/** A clean decaying tone, optionally bending. */
export function ring(hz: number, decay: number, sr: number, bend = 0, attack = 0.001): Buf {
  const n = Math.min(scratch.length, Math.ceil(decay * 7 * sr)); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += (TAU * hz * (1 + bend * (1 - Math.exp(-t / decay)))) / sr; scratch[i] = Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, t / attack, (n - i) / (n * 0.15)); }
  return scratch.subarray(0, n);
}

const LINES = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797];
/** A soft diffuse room around a stereo sound, added on top of it. Eight damped delays feeding each other. */
export function room(o: Stereo, sec: number, size: number, damp: number, wet: number, sr: number): Stereo {
  const n = o[0].length, L = LINES.map((s) => Math.max(8, Math.round(s * size * sr))), lines = L.map((l) => buf(l)), at = L.map(() => 0), lp = L.map(() => 0), fb = L.map((l) => 10 ** ((-3 * l) / (sec * sr))), k = 1 - Math.exp((-TAU * damp) / sr);
  const out = pair(n), v = new Float64Array(8);
  for (let i = lead(n, sec * 1.2, sr) - n; i < n; i++) {
    const j = i < 0 ? i + n : i, a = o[0][j], b = o[1][j]; let sum = 0;
    for (let l = 0; l < 8; l++) { const y = lines[l][at[l]]; lp[l] += k * (y - lp[l]); v[l] = lp[l] * fb[l]; sum += v[l]; }
    sum *= 0.25;
    for (let l = 0; l < 8; l++) { lines[l][at[l]] = v[l] - sum + (l & 1 ? b : a); if (++at[l] === L[l]) at[l] = 0; }
    if (i >= 0) { out[0][j] = v[0] + v[3] - v[4] + v[7]; out[1][j] = v[1] - v[2] + v[5] + v[6]; }
  }
  mix(o[0], out[0], wet); mix(o[1], out[1], wet);
  return o;
}

/** Loudness as the ear weighs it (BS.1770 filters, whole buffer, no gate). */
export function loudness(o: Stereo, sr: number): number {
  let sum = 0;
  for (const c of o) {
    const x = c.slice(); // shelf: +4 dB above 1.7 kHz, then the low cut at 38 Hz
    const A = 10 ** (4 / 40), w = (TAU * 1681.97) / sr, al = Math.sin(w) / (2 * 0.7072), cs = Math.cos(w), rt = 2 * Math.sqrt(A) * al, a0 = A + 1 - (A - 1) * cs + rt;
    const b0 = (A * (A + 1 + (A - 1) * cs + rt)) / a0, b1 = (-2 * A * (A - 1 + (A + 1) * cs)) / a0, b2 = (A * (A + 1 + (A - 1) * cs - rt)) / a0, a1 = (2 * (A - 1 - (A + 1) * cs)) / a0, a2 = (A + 1 - (A - 1) * cs - rt) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    svf(x, 'high', 38, 0.5, sr); let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; sum += e / x.length;
  }
  return -0.691 + 10 * Math.log10(sum + 1e-12);
}
export function peak(o: Stereo): number { let p = 0; for (const c of o) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > p) p = a; } return p; }
export function scale(o: Stereo, g: number): Stereo { for (const c of o) for (let i = 0; i < c.length; i++) c[i] *= g; return o; }
/** Bend what rises above `from` so that nothing passes `top`. */
export function soften(o: Stereo, from: number, top: number): Stereo {
  const d = top - from; for (const c of o) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > from) c[i] = Math.sign(c[i]) * (from + d * Math.tanh((a - from) / d)); } return o;
}
/** Bring to a loudness, then round the peaks. */
export function settle(o: Stereo, lufs: number, sr: number, top = 0.7): Stereo { return soften(scale(o, 10 ** ((lufs - loudness(o, sr)) / 20)), top * 0.6, top); }

/** Turn a recording into a ring by laying its last seconds over its first. */
export function seamless(o: Buf[], fade: number): Buf[] {
  const n = o[0].length, f = Math.min(Math.floor(fade), Math.floor(n / 3));
  return o.map((c) => {
    const y = c.slice(0, n - f);
    for (let i = 0; i < f; i++) { const a = ((i + 0.5) / f) * (Math.PI / 2); y[i] = c[i] * Math.sin(a) + c[n - f + i] * Math.cos(a); }
    return y;
  });
}
