// The music's energy as a few calm numbers for the scene. Works on the analyser's arrays and never allocates while running.
import type { Levels } from './index.ts';

const FLOOR = -100;
/** Follows the loudest recent level so a quiet recording still moves the room. Fast up, slow down. */
class Range {
  top: number; private readonly least: number; private readonly span: number;
  constructor(least: number, span: number) { this.least = least; this.top = least; this.span = span; }
  place(db: number, dt: number): number {
    const want = Math.max(this.least, db);
    this.top += (want - this.top) * (1 - Math.exp(-dt / (want > this.top ? 0.12 : 9)));
    return Math.max(0, Math.min(1, 1 + (db - this.top) / this.span));
  }
}
const ease = (v: number, to: number, dt: number, up: number, down: number) => v + (to - v) * (1 - Math.exp(-dt / (to > v ? up : down)));

export class Pulse {
  readonly out: Levels = { rms: 0, low: 0, mid: 0, high: 0, beat: 0 };
  private readonly edges: number[];
  private readonly all = new Range(-34, 30);
  private readonly bands = [new Range(-38, 26), new Range(-46, 30), new Range(-62, 30)];
  private readonly flux = new Float32Array(90); // about 1.5 s of frames
  private fluxAt = 0; private fluxN = 0;
  private bass = 0; private bassTop = 0; private since = 1;

  constructor(rate: number, bins: number) {
    const bin = (hz: number) => Math.max(1, Math.min(bins - 1, Math.round((hz / (rate / 2)) * bins)));
    this.edges = [bin(35), bin(140), bin(250), bin(2200), bin(4000), bin(11000)];
  }

  /** `wave` is the time signal, `spectrum` in dB per bin, `dt` seconds since the last call. */
  read(wave: Float32Array, spectrum: Float32Array, dt: number): Levels {
    const o = this.out, step = Math.min(0.1, Math.max(0.001, dt));
    let sum = 0; for (let i = 0; i < wave.length; i += 2) sum += wave[i] * wave[i];
    const rms = 10 * Math.log10(sum / (wave.length / 2) + 1e-10);
    o.rms = ease(o.rms, this.all.place(rms, step), step, 0.03, 0.22);
    let lowPower = 0;
    for (let b = 0; b < 3; b++) {
      let p = 0; for (let i = this.edges[b * 2]; i <= this.edges[b * 2 + 1]; i++) if (spectrum[i] > FLOOR) p += 10 ** (spectrum[i] / 10);
      if (b === 0) lowPower = p;
      const v = this.bands[b].place(10 * Math.log10(p + 1e-10), step);
      if (b === 0) o.low = ease(o.low, v, step, 0.02, 0.16); else if (b === 1) o.mid = ease(o.mid, v, step, 0.03, 0.2); else o.high = ease(o.high, v, step, 0.02, 0.14);
    }
    this.kick(Math.sqrt(lowPower), step);
    return o;
  }

  /** A kick is a sudden rise of the bass that stands out from the last second and a half. */
  private kick(bass: number, dt: number): void {
    const o = this.out, n = this.fluxN;
    const rise = Math.max(0, bass - this.bass) * (1 / 60 / dt); this.bass = bass;
    this.bassTop = Math.max(bass, this.bassTop * Math.exp(-dt / 2.5));
    let mean = 0, dev = 0;
    for (let i = 0; i < n; i++) mean += this.flux[i]; mean /= n || 1;
    for (let i = 0; i < n; i++) dev += (this.flux[i] - mean) ** 2; dev = Math.sqrt(dev / (n || 1));
    this.flux[this.fluxAt] = rise; this.fluxAt = (this.fluxAt + 1) % this.flux.length; this.fluxN = Math.min(this.flux.length, n + 1);
    this.since += dt;
    o.beat = o.beat < 0.004 ? 0 : o.beat * Math.exp(-dt / 0.15);
    if (n > 12 && this.since > 0.21 && bass > 0.004 && bass > this.bassTop * 0.45 && rise > mean + 1.7 * dev && rise > this.bassTop * 0.07) { o.beat = 1; this.since = 0; }
  }

  /** The music stopped: settle within a moment, then stay at zero. */
  rest(dt: number): Levels {
    const o = this.out, k = Math.exp(-Math.max(0, dt) / 0.09);
    o.rms = o.rms * k < 0.003 ? 0 : o.rms * k; o.low = o.low * k < 0.003 ? 0 : o.low * k; o.mid = o.mid * k < 0.003 ? 0 : o.mid * k; o.high = o.high * k < 0.003 ? 0 : o.high * k; o.beat = o.beat * k < 0.003 ? 0 : o.beat * k;
    this.fluxN = 0; this.bass = 0;
    return o;
  }
}
