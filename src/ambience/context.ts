// The one AudioContext of the cabin. Music, room sounds and effects each hold it while they sound; half a minute after the last
// one lets go it is suspended, because a running context keeps the audio device and a processor core awake.
import { Fader, settleAll } from './fader.ts';

export type Holder = 'music' | 'cross' | 'room' | 'effect';
const REST = 30_000;
let ctx: AudioContext | null = null, out: GainNode | null = null, straight: Fader | null = null, bent: Fader | null = null, bending = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const holders = new Set<Holder>(), waiting = new Set<() => void>();

/** Straight up to 0.94, then bends gently so that several sources together never clip hard. Input and output are halved around it. */
export function ceilingCurve(n = 4097): Float32Array<ArrayBuffer> {
  const c = new Float32Array(n), knee = 0.94, room = 1 - knee;
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(x); c[i] = (Math.sign(x) * (a <= knee ? a : knee + room * Math.tanh((a - knee) / room))) / 2; }
  return c;
}

export function audio(): AudioContext {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: 'interactive' }); // small buffers: gapless joins are placed by the render clock
  out = new GainNode(ctx, { gain: 0.5 }); const back = new GainNode(ctx, { gain: 2 });
  straight = new Fader(ctx, 1); bent = new Fader(ctx, 0);
  out.connect(straight.node).connect(back); out.connect(new WaveShaperNode(ctx, { curve: ceilingCurve() })).connect(bent.node).connect(back); back.connect(ctx.destination);
  ctx.addEventListener('statechange', () => { if (ctx!.state === 'running') { for (const f of [...waiting]) f(); } else if (holders.size && !timer) void ctx!.resume().catch(() => {}); });
  // Browsers keep a new context silent until the listener touches the page.
  const touch = () => { if (holders.size && ctx!.state !== 'running') void ctx!.resume().catch(() => {}); };
  for (const k of ['pointerdown', 'keydown', 'touchend'] as const) addEventListener(k, touch, { capture: true, passive: true });
  return ctx;
}
/** Where everything ends up. */
export const output = (): AudioNode => { audio(); return out!; };

export function hold(who: Holder): void {
  const a = audio(); holders.add(who); clearTimeout(timer); timer = undefined; settleAll(); ceil();
  if (a.state !== 'running') void a.resume().catch(() => {});
}
export function letGo(who: Holder): void {
  if (!holders.delete(who)) return; ceil();
  if (holders.size || !ctx) return;
  clearTimeout(timer); timer = setTimeout(() => { if (!holders.size && ctx?.state === 'running') void ctx.suspend().catch(() => {}); }, REST);
}
/** Music alone passes untouched; the ceiling only counts while something else sounds with it. Both agree below the knee, so moving over is silent.
 *  Two paths instead of one switched curve: a block that is rendered while a curve is being replaced comes out empty. */
function ceil(): void {
  const want = [...holders].some((h) => h !== 'music');
  if (want === bending || !straight || !bent) return;
  const start = Fader.soon(ctx!); bending = want; straight.to(want ? 0 : 1, 0.01, start); bent.to(want ? 1 : 0, 0.01, start);
}
/** Resolves once the sound card runs. Wireless headphones may take seconds. false: it does not answer, or the browser wants a click first. */
export function awake(ms = 8000): Promise<boolean> {
  const a = audio(); if (a.state === 'running') return Promise.resolve(true);
  return new Promise((done) => {
    const end = (v: boolean) => { waiting.delete(yes); clearTimeout(t); done(v); }, yes = () => end(true), t = setTimeout(() => end(a.state === 'running'), ms);
    waiting.add(yes); a.resume().then(yes, () => {});
  });
}
/** The clock of a context can stay frozen after the laptop slept or a device vanished. A short suspend starts it again. */
let last = -1, moved = 0;
export function checkClock(): void {
  if (!ctx || ctx.state !== 'running') { last = -1; return; }
  const now = performance.now(); if (ctx.currentTime !== last) { last = ctx.currentTime; moved = now; return; }
  if (now - moved < 1000) return; moved = now;
  void ctx.suspend().then(() => { if (holders.size) return ctx!.resume(); }).catch(() => {});
}
let late = 0;
/** Seconds between a sample leaving the graph and reaching the ear, smoothed so a clock never jumps. */
export function latency(): number {
  if (!ctx) return 0;
  const v = Math.min(1, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));
  late = late === 0 || Math.abs(v - late) > 0.08 ? v : late + (v - late) * 0.02;
  return late;
}
