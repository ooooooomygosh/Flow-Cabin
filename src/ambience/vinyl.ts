// What a record adds to the music: a rounder top, a little warmth, a motor that is almost steady, and the surface under the needle.
// At 0 nothing but a unity gain is left in the path, so every sample passes unchanged.
import { Fader } from './fader.ts';
import { loops } from './render.ts';

export interface Vinyl { input: AudioNode; output: AudioNode; set(amount: number): void; /** The surface is only heard while the record turns. */ run(on: boolean): void }

const TURN = 100 / 3 / 60; // 33⅓ rpm in Hz
/** Peak speed deviation at full wear, as a fraction. 0.22 % stays under what the ear reads as out of tune. */
export const WOW = 0.0018, FLUTTER = 0.0004;
export const wowDepth = (amount: number) => (WOW * amount) / (2 * Math.PI * TURN);
export const flutterDepth = (amount: number) => (FLUTTER * amount) / (2 * Math.PI * 6.1);
export const cutoff = (amount: number) => 19000 * (6800 / 19000) ** amount;
/** How far the music is pushed into the curve, and how lopsided it sits there: that gives the even harmonics of a real groove. */
export const drive = (amount: number) => 0.25 + 0.75 * amount;
export const lean = (amount: number) => 0.05 * amount * drive(amount);
/** Brings small signals back to where they were. */
export const makeup = (amount: number) => 1 / (drive(amount) * (1 - Math.tanh(lean(amount)) ** 2));
/** Rounds the peaks and leaves small signals alone, for inputs up to ±2. One curve for every amount: replacing it while music runs would drop a block. */
export function groove(n = 8193): Float32Array<ArrayBuffer> { const c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * 2); return c; }

export function createVinyl(ctx: BaseAudioContext, surface: typeof loops = loops): Vinyl {
  const input = new GainNode(ctx), output = new GainNode(ctx), clean = new Fader(ctx, 1), worn = new Fader(ctx, 0), noise = new Fader(ctx, 0);
  const wow = new DelayNode(ctx, { maxDelayTime: 0.05, delayTime: 0.006 }), push = new Fader(ctx, drive(0) / 2), sat = new WaveShaperNode(ctx, { curve: groove(), oversample: '2x' }), back = new Fader(ctx, makeup(0)), rumble = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 24, Q: 0.6 }), warm = new BiquadFilterNode(ctx, { type: 'lowshelf', frequency: 220, gain: 0 }), top = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 19000, Q: -1 });
  wow.connect(push.node).connect(sat).connect(back.node).connect(rumble).connect(warm).connect(top).connect(worn.node);
  input.connect(clean.node).connect(output);
  let amount = 0, wired = false, aired = false, on = false, turning: { stop(): void; depth: GainNode; shake: GainNode; off: ConstantSourceNode } | null = null, buffers: AudioBuffer[] | null = null, playing: AudioBufferSourceNode[] = [], off: ReturnType<typeof setTimeout> | undefined;

  function motor() {
    const lfo = new OscillatorNode(ctx, { frequency: TURN }), fl = new OscillatorNode(ctx, { frequency: 6.1 }), depth = new GainNode(ctx, { gain: 0 }), shake = new GainNode(ctx, { gain: 0 }), off = new ConstantSourceNode(ctx, { offset: 0 }); // its constant part is taken out again by the rumble filter
    lfo.connect(depth).connect(wow.delayTime); fl.connect(shake).connect(wow.delayTime); off.connect(sat); lfo.start(); fl.start(); off.start();
    return { depth, shake, off, stop: () => { for (const o of [lfo, fl, off]) { o.stop(); o.disconnect(); } depth.disconnect(); shake.disconnect(); } };
  }
  /** Hang the worn path next to the clean one and blend over; take it down again once it is silent. */
  function wire() {
    const want = amount > 0, start = Fader.soon(ctx) + (want && !wired ? 0.026 : 0); clearTimeout(off); // a fresh path first fills its delay line and lets its filters settle
    if (want && !wired) { wired = true; turning ??= motor(); worn.jump(0); input.connect(wow); worn.node.connect(output); noise.node.connect(output); }
    if (!wired || want === aired) return; // a slider on the move only turns the wear, it does not start the blend again
    aired = want; clean.to(want ? 0 : 1, 0.09, start); worn.to(want ? 1 : 0, 0.09, start);
    if (!want) off = setTimeout(() => { if (amount > 0) return; wired = false; input.disconnect(wow); worn.node.disconnect(); noise.node.disconnect(); turning?.stop(); turning = null; hush(); }, 700);
  }
  function hush() { for (const s of playing) { try { s.stop(); } catch { /* never started */ } s.disconnect(); } playing = []; }
  function dust() {
    const audible = on && amount > 0;
    if (audible && !playing.length && buffers) for (const b of buffers) { const s = new AudioBufferSourceNode(ctx, { buffer: b, loop: true }); s.connect(noise.node); s.start(0, Math.random() * b.duration); playing.push(s); }
    if (audible && !buffers) { buffers = []; void surface('surface', (s) => { buffers!.push(s.buffer); }).then(() => dust()); }
    noise.to(audible ? 10 ** ((-14 + 20 * amount) / 20) : 0, audible ? 0.35 : 0.15);
    if (!audible) setTimeout(() => { if (!(on && amount > 0)) hush(); }, 400);
  }
  return {
    input, output,
    set(v) {
      const next = Math.max(0, Math.min(1, v)), fresh = !wired; if (next === amount) return; amount = next; wire();
      if (amount > 0) {
        const t = ctx.currentTime;
        if (fresh) { push.jump(drive(amount) / 2); back.jump(makeup(amount)); } else { const at = Fader.soon(ctx); push.glide(drive(amount) / 2, 0.06, at); back.glide(makeup(amount), 0.06, at); }
        turning!.off.offset.setTargetAtTime(lean(amount) / 2, t, 0.03);
        top.frequency.setTargetAtTime(cutoff(amount), t, 0.05); warm.gain.setTargetAtTime(1.6 * amount, t, 0.05);
        turning!.depth.gain.setTargetAtTime(wowDepth(amount), t, 0.1); turning!.shake.gain.setTargetAtTime(flutterDepth(amount), t, 0.1);
      }
      dust();
    },
    run(v) { if (v === on) return; on = v; dust(); },
  };
}
