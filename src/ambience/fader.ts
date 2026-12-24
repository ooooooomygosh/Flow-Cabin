// A gain that can be sent somewhere else at any moment without a step.
// Web Audio starts a ramp at the previous event, however old it is, so every move has to begin with an event at its own start.
// Keep the calls few: a block rendered while events are being written holds its value, which during a steep move is a tiny step.

const moving = new Set<Fader>(); let timer: ReturnType<typeof setTimeout> | undefined;
/** Chromium stops moving a gain when the sound going into it ends, and leaves it wherever it was: the next sound would come out at a random level.
 *  So every finished move is written down once more, a moment later or at the latest when something is about to sound. */
export function settleAll(): void {
  clearTimeout(timer); timer = undefined; let running = false;
  for (const f of moving) if (f.settle()) moving.delete(f); else running ||= f.running;
  if (running) timer = setTimeout(settleAll, 150);
}
function follow(f: Fader): void { moving.add(f); timer ??= setTimeout(settleAll, 150); }

export class Fader {
  readonly node: GainNode;
  private readonly ctx: BaseAudioContext;
  private a: number; private b: number; private t0 = 0; private t1 = 0; private kind: 'line' | 'glide' | 'rise' | 'fall' = 'line';
  constructor(ctx: BaseAudioContext, value: number) { this.ctx = ctx; this.node = new GainNode(ctx, { gain: value }); this.node.gain.setValueAtTime(value, 0); this.a = this.b = value; }
  get running(): boolean { return this.ctx.state === 'running'; }
  /** True once the last move is over and its value is certain. */
  settle(): boolean { const t = this.ctx.currentTime; if (t <= this.t1) return false; this.node.gain.setValueAtTime(this.b, t); return true; }
  /** The earliest start for a move from here on. Two faders that must agree at every moment share one. */
  static soon(ctx: BaseAudioContext): number { return ctx.currentTime + 0.004; }
  /** Value at a context time, from the plan rather than from the last rendered block. */
  at(t: number): number {
    if (t >= this.t1) return this.b; if (t <= this.t0) return this.a;
    const u = (t - this.t0) / (this.t1 - this.t0);
    return this.kind === 'line' ? this.a + (this.b - this.a) * u : this.kind === 'glide' ? this.a * (this.b / this.a) ** u : this.kind === 'rise' ? this.b * Math.sin((u * Math.PI) / 2) : this.a * Math.cos((u * Math.PI) / 2);
  }
  private from(start: number): number { const v = this.at(start), p = this.node.gain; p.cancelAndHoldAtTime(start); p.setValueAtTime(v, start); return v; }
  /** Straight to `value` within `seconds`. The start lies a moment ahead, past what is being rendered right now. */
  to(value: number, seconds: number, start = Fader.soon(this.ctx)): void {
    this.a = this.from(start); this.b = value; this.t0 = start; this.t1 = start + Math.max(0.002, seconds); this.kind = 'line'; this.node.gain.linearRampToValueAtTime(value, this.t1); follow(this);
  }
  /** The same in equal ratios. Two of these in a row, one the inverse of the other, cancel at every moment of the move. Never to or from 0. */
  glide(value: number, seconds: number, start = Fader.soon(this.ctx)): void {
    this.a = this.from(start); this.b = value; this.t0 = start; this.t1 = start + seconds; this.kind = 'glide'; this.node.gain.exponentialRampToValueAtTime(value, this.t1); follow(this);
  }
  /** One half of an equal-power crossfade: from 0 up to 1, or from here down to 0. */
  power(rise: boolean, seconds: number, start: number, table: (rise: boolean, from: number) => Float32Array<ArrayBuffer>): void {
    if (rise) this.jump(0, start); const v = rise ? 1 : this.from(start);
    this.a = rise ? 0 : v; this.b = rise ? 1 : 0; this.t0 = start; this.t1 = start + seconds; this.kind = rise ? 'rise' : 'fall'; this.node.gain.setValueCurveAtTime(table(rise, v), start, seconds); follow(this);
  }
  /** Only for moments nobody hears. */
  jump(value: number, when = this.ctx.currentTime): void { this.node.gain.cancelScheduledValues(0); this.node.gain.setValueAtTime(value, 0); this.node.gain.setValueAtTime(value, when); this.a = this.b = value; this.t0 = this.t1 = 0; this.kind = 'line'; }
}
