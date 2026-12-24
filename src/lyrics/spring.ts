// A damped spring solved in closed form: the position at any moment, without integration steps.

export interface Tune { k: number; c: number; m: number }
const M = .9;
/** Following the song. `gap` is the time between two line starts in seconds: fast songs get a stiffer spring. */
export function flowTune(gap: number): Tune {
  const ms = Math.max(100, Math.min(800, gap * 1000)), k = 170 + 50 * (1 - (ms - 100) / 700) ** .2;
  return { k, c: 2.2 * Math.sqrt(k), m: M };
}
/** Seeking, coming back from browsing, the first line. */
export const JUMP: Tune = { k: 90, c: 15, m: M };

export class Spring {
  target: number;
  private from: number; private speed = 0; private at0 = 0; private tune: Tune = JUMP; private rest = true;
  private queued: { target: number; at: number; tune: Tune } | null = null;
  constructor(x = 0) { this.target = this.from = x; }

  /** Start moving at `now + delay`. A move already under way keeps its speed. */
  to(target: number, now: number, tune: Tune, delay = 0): void {
    if (delay > 0) { this.queued = target === this.target && this.rest ? null : { target, at: now + delay, tune }; return; }
    this.queued = null; if (target === this.target && this.rest) return;
    const [x, v] = this.read(now);
    this.from = x; this.speed = v; this.at0 = now; this.target = target; this.tune = tune; this.rest = false;
  }
  jump(x: number): void { this.queued = null; this.target = this.from = x; this.speed = 0; this.rest = true; }
  /** Slide the whole motion by a distance, without disturbing it. */
  slide(by: number): void { this.from += by; this.target += by; if (this.queued) this.queued.target += by; }
  /** Where a pending or running move will end. */
  get goal(): number { return this.queued?.target ?? this.target; }
  get moving(): boolean { return !this.rest || this.queued != null; }

  step(now: number): number {
    const q = this.queued; if (q && now >= q.at) this.to(q.target, q.at, q.tune);
    if (this.rest) return this.target;
    const [x, v] = this.read(now);
    if (now - this.at0 > .05 && Math.abs(x - this.target) < .05 && Math.abs(v) < 2) { this.from = this.target; this.speed = 0; this.rest = true; return this.target; }
    return x;
  }

  /** Position and speed at `now`. */
  private read(now: number): [number, number] {
    if (this.rest) return [this.target, 0];
    const { k, c, m } = this.tune, t = Math.max(0, now - this.at0), d = this.from - this.target, v0 = this.speed;
    const w = Math.sqrt(k / m), z = c / (2 * Math.sqrt(k * m));
    if (z < .9999) {
      const wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * t), b = (v0 + z * w * d) / wd, cos = Math.cos(wd * t), sin = Math.sin(wd * t);
      return [this.target + e * (d * cos + b * sin), e * ((b * wd - z * w * d) * cos - (d * wd + z * w * b) * sin)];
    }
    if (z < 1.0001) { const e = Math.exp(-w * t), b = v0 + w * d; return [this.target + (d + b * t) * e, (b - w * (d + b * t)) * e]; }
    const s = w * Math.sqrt(z * z - 1), r1 = -z * w + s, r2 = -z * w - s, a = (v0 - r2 * d) / (r1 - r2), b = d - a, e1 = a * Math.exp(r1 * t), e2 = b * Math.exp(r2 * t);
    return [this.target + e1 + e2, r1 * e1 + r2 * e2];
  }
}

/** Delays for a wave that runs down the page: 50 ms a line, getting quicker below the active one. */
export function cascade(count: number, active: number): number[] {
  const out: number[] = []; let at = 0, step = .05;
  for (let i = 0; i < count; i++) { out.push(at); if (i >= active) step /= 1.05; at += step; }
  return out;
}
