// The line in the glass is a taut cord: one can pull it, let go, and the waves run out along it. Pure numbers, tested in node.
export const N = 96;
/** What a line is made of: how fast waves run (lengths of the line a second), how soon they die, how firmly it lies in its bed, how round it bends (0 a thread, 1 a rail). */
export interface Stuff { pace: number; rest: number; bed: number; round: number }

export class Cord {
  readonly y = new Float32Array(N + 1); private readonly v = new Float32Array(N + 1); private readonly a = new Float32Array(N + 1); private left = 0;
  stuff: Stuff = { pace: 3, rest: 6, bed: 0, round: .1 };
  /** Nothing moves any more. */
  still = true;
  /** One moment. `pull`: a finger holds the place `at` (0…1) of the line `to` pixels away from where it lies. */
  step(dt: number, pull: { at: number; to: number } | null): void {
    if (this.still && !pull) return; const { y, v, a } = this, { pace, rest, bed } = this.stuff, h = 1 / 600, c = (pace * N) ** 2, thick = 40; let most = 0;
    const i0 = pull ? Math.max(1, Math.min(N - 1, Math.round(pull.at * N))) : -1; this.left = Math.min(this.left + dt, .05);
    for (; this.left >= h; this.left -= h) {
      for (let i = 1; i < N; i++) a[i] = c * (y[i - 1] - 2 * y[i] + y[i + 1]) - bed * y[i] - rest * v[i] + thick * (v[i - 1] - 2 * v[i] + v[i + 1]); // the last part takes the sharp little waves first
      const was = i0 > 0 ? y[i0] : 0; for (let i = 1; i < N; i++) { v[i] += a[i] * h; y[i] += v[i] * h; }
      if (i0 > 0) { y[i0] = was + (pull!.to - was) * h * 60; v[i0] = 0; } // where the finger is, only the finger counts
    }
    for (let i = 1; i < N; i++) most = Math.max(most, Math.abs(y[i]), Math.abs(v[i]) * .02);
    this.still = !pull && most < .05; if (this.still) this.rest();
  }
  rest(): void { this.y.fill(0); this.v.fill(0); this.left = 0; this.still = true; }
  /** How far the line is out of its bed at this place, 0…1. A round one is smoothed over a stretch. */
  at(u: number): number {
    if (this.still) return 0; const y = this.y, x = Math.max(0, Math.min(1, u)) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i, s = Math.round(this.stuff.round * 7); if (!s) return y[i] + (y[i + 1] - y[i]) * f;
    let sum = 0, w = 0; for (let k = -s; k <= s + 1; k++) { const j = i + k, q = 1 - Math.abs(k - f) / (s + 1); if (q <= 0) continue; w += q; if (j > 0 && j < N) sum += y[j] * q; } return sum / w;
  }
}

/** Marks along a song: whole, easy numbers of seconds, three to seven of them. */
export function marks(len: number): number[] { if (!(len > 0)) return []; const step = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => len / s <= 7) ?? 7200, out: number[] = []; for (let t = step; t < len - step * .35; t += step) out.push(t); return out; }
/** Steady numbers 0…1 that belong to a song: its sky and its snow are always the same. */
export function own(id: string): (i: number) => number { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (i) => { let x = Math.imul(h ^ Math.imul(i + 1, 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }; }
/** Smooth noise, −1…1. */
export function drift(x: number, seed = 0): number { const i = Math.floor(x), f = x - i, h = (n: number) => { const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453; return s - Math.floor(s); }, k = f * f * (3 - 2 * f); return (h(i) * (1 - k) + h(i + 1) * k) * 2 - 1; }

/** The stars of a song along its line: where (0…1), how high (−1…1), how large (0…1). The same song has always the same ones; they never crowd and never stand in a row. */
export interface Point { u: number; y: number; r: number }
export function sky(id: string): Point[] {
  const o = own(id), n = 6 + Math.floor(o(1) * 3), at: number[] = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + .55 + o(i + 10) ** 1.4 * 1.1); const all = at[n - 1]; let was = 0;
  return at.map((x, i) => { let y = 0; if (i && i < n - 1) { y = o(i + 30) * 2 - 1; if (Math.abs(y - was) < .45) y = was > 0 ? was - .45 - o(i + 50) * .5 : was + .45 + o(i + 50) * .5; } was = y; return { u: x / all, y, r: i % (n - 1) ? o(i + 70) ** 1.6 : .8 }; });
}
