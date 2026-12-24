// Two decks and the ways to go from one to the other. Knows nothing about queues.
import { Fader, audio, awake, checkClock, createVinyl, hold, latency, letGo, output, type Vinyl } from '../ambience/index.ts';
import type { Clock } from './clock.ts';
import type { Levels } from './index.ts';
import { powerCurve } from './gain.ts';
import { Pulse } from './pulse.ts';

/** blocked: no sound without a click. stopped: something newer took over. */
export type Cause = 'network' | 'format' | 'timeout' | 'blocked' | 'stopped';
export class DeckError extends Error { override readonly cause: Cause; constructor(cause: Cause) { super(cause); this.cause = cause; } }
export interface Cue { readonly id: number }
export interface Reading { position: number; duration: number; /** Seconds from the start that are ready to play. */ buffered: number }
export interface Engine {
  /** Load into a free deck, silent, waiting at `at` seconds. */
  cue(url: string, at: number, gain: number, signal: AbortSignal): Promise<Cue>;
  /** It becomes the music now. */
  start(c: Cue, fadeIn: number): Promise<void>;
  /** Equal-power hand-over from what sounds now. Resolves once the new one runs. */
  cross(c: Cue, seconds: number): Promise<void>;
  /** Back to back, without a gap. Resolves when the old one has ended. */
  join(c: Cue): Promise<void>;
  /** Take back a cross or join that has not happened yet. */
  unjoin(): void;
  /** Fade out what sounds and forget it. */
  clear(seconds: number): void;
  drop(c: Cue): void;
  pause(): void;
  resume(): Promise<void>;
  seek(c: Cue, seconds: number): void;
  /** Of the live deck. */
  read(): Reading;
  /** Loudness correction of a deck, sounding or not. */
  gain(c: Cue, v: number): void;
  volume(v: number): void;
  /** A fader of its own for falling asleep and for a song that comes up slowly. It may be set before anything sounds. */
  dim(to: number, seconds: number): void;
  vinyl(amount: number): void;
  levels(): Levels;
  on: { ended(c: Cue): void; failed(c: Cue, cause: Cause): void; waiting(c: Cue, on: boolean): void };
}

const PAUSE = 0.12;
const LEAD = 0.25; // the second deck of a join starts this early and waits in its delay line
const SEAM = 0.002; // joined tracks overlap by this much: more than the clocks can be wrong, less than the ear can tell
class Deck {
  readonly el = new Audio();
  readonly delay: DelayNode; readonly trim: Fader; readonly fade: Fader;
  cue: Cue | null = null;
  /** Context time after which the last fade-out is over. */
  quietAt = 0;
  /** Seconds the sound waits in the delay line. */
  held = 0;
  /** Set while a seek is under way: the newest target. */
  want: number | null = null; seeking = false;
  /** The position never reads less than this, so output latency does not show up as a step back. */
  anchor = 0;
  run = false;
  private readonly ctx: AudioContext;
  constructor(ctx: AudioContext, bus: AudioNode) {
    this.ctx = ctx; this.el.crossOrigin = 'anonymous'; this.el.preload = 'auto';
    this.delay = new DelayNode(ctx, { maxDelayTime: 1, delayTime: 0 }); this.trim = new Fader(ctx, 1); this.fade = new Fader(ctx, 0);
    new MediaElementAudioSourceNode(ctx, { mediaElement: this.el }).connect(this.delay).connect(this.trim.node).connect(this.fade.node).connect(bus);
  }
  get length(): number { return Number.isFinite(this.el.duration) ? this.el.duration : 0; }
  get position(): number {
    if (this.want !== null) return this.want;
    const p = Math.max(this.anchor, this.el.currentTime - this.held - latency());
    return this.length ? Math.min(this.length, p) : p;
  }
  /** Whole samples only: a fraction would make the delay line interpolate and soften the treble. */
  setHeld(sec: number): void { const n = Math.round(Math.max(0, Math.min(0.9, sec)) * this.ctx.sampleRate); this.held = n / this.ctx.sampleRate; this.delay.delayTime.cancelScheduledValues(0); this.delay.delayTime.value = this.held; }
  free(): void {
    this.cue = null; this.run = false; this.want = null; this.seeking = false; this.anchor = 0; this.el.pause();
    if (this.el.hasAttribute('src')) { this.el.removeAttribute('src'); this.el.load(); }
    this.setHeld(0);
  }
}
const until = (t: EventTarget, names: string[], ms: number, signal?: AbortSignal) => new Promise<string>((done) => {
  const end = (n: string) => { clearTimeout(timer); signal?.removeEventListener('abort', f); for (const k of names) t.removeEventListener(k, f); done(n); }, f = (e: Event) => end(e.type), timer = setTimeout(() => end('timeout'), ms);
  for (const k of names) t.addEventListener(k, f); signal?.addEventListener('abort', f);
});

export function createEngine(clock: Clock): Engine {
  // Built on first use: opening the app must not wake the sound card.
  let made: { ctx: AudioContext; decks: Deck[]; bus: GainNode; master: Fader; sleep: Fader; vinyl: Vinyl; analyser: AnalyserNode; pulse: Pulse; wave: Float32Array<ArrayBuffer>; bins: Float32Array<ArrayBuffer> } | null = null;
  let live: Deck | null = null, serial = 0, turn = 0, vol = 1, worn = 0, stopTimer: (() => void) | null = null, low = 1, crossUntil = 0, joining: Deck | null = null;
  const rest: Levels = { rms: 0, low: 0, mid: 0, high: 0, beat: 0 };
  const wait = (ms: number) => new Promise<void>((r) => clock.after(ms, r));

  function studio() {
    if (made) return made;
    const ctx = audio(), bus = new GainNode(ctx), sleep = new Fader(ctx, low), master = new Fader(ctx, vol), analyser = new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0 }), vinyl = createVinyl(ctx);
    bus.connect(vinyl.input); vinyl.output.connect(sleep.node).connect(master.node).connect(output());
    // Listens in front of the volume knob: a quiet evening still moves the room.
    vinyl.output.connect(analyser);
    const decks = [new Deck(ctx, bus), new Deck(ctx, bus)];
    made = { ctx, decks, bus, master, sleep, vinyl, analyser, pulse: new Pulse(ctx.sampleRate, analyser.frequencyBinCount), wave: new Float32Array(analyser.fftSize), bins: new Float32Array(analyser.frequencyBinCount) };
    vinyl.set(worn);
    for (const d of decks) {
      d.el.addEventListener('ended', () => { const c = d.cue; if (!c || d !== live) return; clock.after(d.held * 1000, () => { if (d.cue === c && d === live && d.el.ended) self.on.ended(c); }); });
      d.el.addEventListener('error', () => { const c = d.cue; if (c && d === live && d.el.error) self.on.failed(c, d.el.error.code === MediaError.MEDIA_ERR_NETWORK ? 'network' : 'format'); });
      d.el.addEventListener('waiting', () => { if (d.cue && d === live && d.run) self.on.waiting(d.cue, true); });
      d.el.addEventListener('playing', () => { if (d.cue && d === live) self.on.waiting(d.cue, false); });
    }
    return made;
  }
  const deckOf = (c: Cue) => made?.decks.find((d) => d.cue === c) ?? null;
  const sounding = () => { hold('music'); made?.vinyl.run(true); };
  const silent = () => { if (!live?.run) { made?.vinyl.run(false); letGo('music'); } };

  /** Fade a deck out, then empty it. */
  function leave(d: Deck, seconds: number): void {
    const { ctx } = studio(), c = {} as Cue; d.cue = c; d.run = false; d.want = null; // a private cue: nobody else can claim it before the fade is over
    if (live === d) live = null;
    const s = ctx.state === 'running' && !d.el.paused ? Math.max(0.012, seconds) : 0;
    if (!s) { d.fade.jump(0); d.quietAt = 0; d.free(); silent(); return; }
    d.fade.to(0, s); d.quietAt = ctx.currentTime + s + 0.005;
    clock.after(s * 1000 + 40, () => { if (d.cue === c) d.free(); silent(); });
  }
  /** What is still fading away from a crossfade goes at once when the listener does something. */
  function tails(seconds: number): void { for (const d of made?.decks ?? []) if (d !== live && d.cue?.id === -1) leave(d, seconds); }
  async function run(d: Deck, c: Cue): Promise<void> {
    if (!(await awake())) throw new DeckError('blocked');
    if (d.cue !== c || !d.run) throw new DeckError('stopped');
    try { await d.el.play(); } catch (e) {
      const n = (e as DOMException).name;
      throw new DeckError(n === 'NotAllowedError' ? 'blocked' : n === 'NotSupportedError' ? 'format' : 'stopped');
    }
    if (d.cue !== c || !d.run) throw new DeckError('stopped');
  }
  /** Context time at which the deck's second 0 entered (or would have entered) the graph. Both clocks move in small steps, so the mean of the middle readings is taken: good to half a millisecond. */
  async function origin(d: Deck, ctx: AudioContext, ok: () => boolean, budget: number): Promise<number | null> {
    const v: number[] = [], end = performance.now() + budget;
    while (ok() && performance.now() < end) { const m = d.el.currentTime; if (m > d.anchor + 0.004) v.push(ctx.currentTime - m); await wait(3 + (v.length % 5)); }
    if (!ok() || !v.length) return null;
    const cut = Math.floor(v.length / 5), mid = v.sort((a, b) => a - b).slice(cut, v.length - cut); return mid.reduce((a, b) => a + b) / mid.length;
  }

  const self: Engine = {
    on: { ended() {}, failed() {}, waiting() {} },
    async cue(url, at, gain, signal) {
      const { ctx, decks } = studio(), c: Cue = { id: ++serial };
      const free = decks.filter((d) => d !== live);
      const d = free.find((x) => !x.cue) ?? free.sort((a, b) => a.quietAt - b.quietAt)[0];
      const tail = ctx.state === 'running' ? d.quietAt - ctx.currentTime : 0;
      d.cue = c;
      const gone = () => { if (d.cue === c && d !== live) d.free(); };
      signal.addEventListener('abort', gone, { once: true });
      try {
        if (tail > 0) await wait(tail * 1000 + 10);
        if (signal.aborted || d.cue !== c) throw new DeckError('stopped');
        d.free(); d.cue = c; d.trim.jump(gain); d.fade.jump(0);
        const ready = until(d.el, ['canplay', 'error'], 20_000, signal);
        d.el.src = url; if (at > 0) d.el.currentTime = at; d.anchor = at; // before metadata this is the start position, no second request
        const got = await ready;
        if (signal.aborted || d.cue !== c) throw new DeckError('stopped');
        if (got === 'canplay') return c;
        const code = d.el.error?.code; d.free();
        throw new DeckError(got === 'timeout' ? 'timeout' : code === MediaError.MEDIA_ERR_NETWORK ? 'network' : 'format');
      } finally { signal.removeEventListener('abort', gone); }
    },
    async start(c, fadeIn) {
      studio(); const d = deckOf(c); if (!d) throw new DeckError('stopped');
      if (live && live !== d) leave(live, 0.2);
      turn++; joining = null; stopTimer?.(); stopTimer = null; live = d; d.run = true; sounding();
      try { await run(d, c); } catch (e) { if (d === live && d.cue === c && (e as DeckError).cause !== 'stopped') { d.run = false; silent(); } throw e; }
      d.fade.to(1, fadeIn);
    },
    async cross(c, seconds) {
      const { ctx } = studio(), a = live, b = deckOf(c), t = ++turn; if (!a || !b) throw new DeckError('stopped');
      b.run = true; b.fade.jump(0);
      await run(b, c);
      for (let i = 0; i < 40 && t === turn && b.run && b.el.currentTime <= b.anchor; i++) await wait(5); // the fade begins once it really runs
      if (t !== turn || live !== a) throw new DeckError('stopped');
      const at = ctx.currentTime + 0.01, len = Math.max(0.1, Math.min(seconds, a.length - a.position - 0.03));
      a.fade.power(false, len, at, powerCurve); b.fade.power(true, len, at, powerCurve);
      hold('cross'); crossUntil = at + len; clock.after(len * 1000 + 60, () => { if (ctx.currentTime >= crossUntil - 0.05) letGo('cross'); });
      live = b; const tail: Cue = { id: -1 }; a.cue = tail; a.run = false; a.quietAt = at + len;
      clock.after(len * 1000 + 60, () => { if (a.cue === tail) a.free(); silent(); });
    },
    async join(c) {
      const { ctx } = studio(), a = live, b = deckOf(c), t = ++turn; if (!a || !b) throw new DeckError('stopped');
      const ok = () => t === turn && live === a && b.cue === c;
      const from = await origin(a, ctx, ok, 160); if (!ok()) throw new DeckError('stopped');
      /** When the old deck's last sample leaves its delay line. */
      const end = (from ?? ctx.currentTime - a.el.currentTime) + a.length + a.held;
      const early = (end - LEAD - ctx.currentTime) * 1000; if (early > 0) await wait(early);
      if (!ok()) throw new DeckError('stopped');
      // Good enough on its own. The measurement below then moves it by the last few milliseconds while it is still silent.
      const seam = end - SEAM; b.setHeld(seam - ctx.currentTime - 0.0015); b.run = true; b.fade.jump(0); joining = a;
      if (seam > ctx.currentTime + 0.005) { a.fade.to(0, SEAM, seam); b.fade.to(1, SEAM, seam); } else b.fade.to(1, SEAM);
      await run(b, c); if (!ok()) throw new DeckError('stopped');
      const zero = await origin(b, ctx, ok, 140); if (!ok()) throw new DeckError('stopped');
      if (zero !== null && ctx.currentTime < end - 0.02) b.setHeld(seam - zero);
      const left = (end - ctx.currentTime) * 1000; if (left > 0) await wait(left);
      if (!ok()) throw new DeckError('stopped');
      live = b; joining = null; const tail: Cue = { id: -1 }; a.cue = tail; a.run = false; a.quietAt = ctx.currentTime + 0.05;
      clock.after(60, () => { if (a.cue === tail) a.free(); });
    },
    unjoin() {
      turn++; if (!made) return;
      if (joining && joining === live && joining.run) joining.fade.to(1, 0.012); joining = null; // its fade-out was already planned
      for (const d of made.decks) if (d !== live && d.cue && d.run) { // was about to take over: back to its first second
        d.run = false; d.fade.jump(0); d.el.pause(); d.el.currentTime = 0; d.setHeld(0); d.anchor = 0;
      }
    },
    clear(seconds) { turn++; joining = null; stopTimer?.(); stopTimer = null; tails(Math.min(seconds, 0.15)); if (live) leave(live, seconds); },
    drop(c) { const d = deckOf(c); if (d) { if (d === live) leave(d, 0.03); else d.free(); } },
    pause() {
      self.unjoin(); const d = live; if (!d || !made) return;
      const { ctx } = made; d.run = false; tails(PAUSE);
      if (ctx.state !== 'running' || d.el.paused) { d.el.pause(); silent(); return; }
      d.fade.to(0, PAUSE); stopTimer?.();
      stopTimer = clock.after(PAUSE * 1000 + 15, () => {
        stopTimer = null; if (d !== live || d.run) return;
        const at = d.position; d.el.pause();
        if (d.held) { d.el.currentTime = Math.max(0, d.el.currentTime - d.held); d.setHeld(0); d.anchor = Math.max(d.anchor, Math.min(at, d.el.currentTime)); }
        silent();
      });
    },
    async resume() {
      const d = live; if (!d || !d.cue || !made) throw new DeckError('stopped');
      const c = d.cue, paused = d.el.paused; stopTimer?.(); stopTimer = null; d.run = true; sounding();
      try { await run(d, c); } catch (e) { if (d === live && d.cue === c && (e as DeckError).cause !== 'stopped') { d.run = false; silent(); } throw e; }
      if (!d.seeking) d.fade.to(1, paused ? PAUSE : 0.05);
    },
    seek(c, seconds) {
      const d = deckOf(c); if (!d) return;
      if (d === live) { self.unjoin(); tails(0.15); }
      d.want = d.length ? Math.max(0, Math.min(seconds, d.length - 0.2)) : Math.max(0, seconds);
      if (d.seeking) return; d.seeking = true;
      void (async () => {
        const ok = () => d.cue === c;
        if (d === live && d.run && !d.el.paused) { d.fade.to(0, 0.03); await wait(42); }
        while (ok() && d.want !== null) {
          const to = d.want; d.setHeld(0); d.el.currentTime = to; d.anchor = to;
          await until(d.el, ['seeked', 'error', 'emptied'], 12_000); if (!ok()) return;
          if (d.el.readyState < 3 && !d.el.error) await until(d.el, ['canplay', 'seeking', 'error', 'emptied'], 12_000);
          if (ok() && d.want === to) d.want = null;
        }
        if (!ok()) return; d.seeking = false;
        if (d === live && d.run) d.fade.to(1, 0.05);
      })();
    },
    read() {
      const d = live; if (!d) return { position: 0, duration: 0, buffered: 0 };
      const b = d.el.buffered, t = d.el.currentTime; let end = 0;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) >= t) end = b.end(i);
      checkClock();
      return { position: d.position, duration: d.length, buffered: end };
    },
    gain(c, v) { deckOf(c)?.trim.to(v, 0.2); },
    volume(v) { vol = v; made?.master.to(v, 0.05); },
    dim(to, seconds) { low = to; made?.sleep.to(to, seconds); },
    vinyl(v) { worn = v; made?.vinyl.set(v); },
    levels: (() => {
      let last = 0;
      return () => {
        if (!made) return rest;
        const now = performance.now(), dt = (now - last) / 1000; if (dt < 0.004) return made.pulse.out; last = now;
        if (!live?.run || made.ctx.state !== 'running') return made.pulse.rest(dt);
        made.analyser.getFloatTimeDomainData(made.wave); made.analyser.getFloatFrequencyData(made.bins);
        return made.pulse.read(made.wave, made.bins, dt);
      };
    })(),
  };
  return self;
}
