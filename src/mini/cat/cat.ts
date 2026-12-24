// One small animal: keeps its pose, goes from one to the next, breathes, looks after the pointer, and feels the hand.
import { ACTS, BLISS, LYING, PAGE, PEEK, REST, blink, drowse, needs, smile, way, type Act, type Frame, type Pose, type Step } from './acts.ts';
import { CatView, STILL, type Bend } from './draw.ts';
import { ROOM } from '../shape.ts';
import { createStroke, createTease, wants, whim, type Around, type Whim } from './mind.ts';

/** A value on a spring. */
class Spring {
  v: number; to: number; private s = 0; private readonly k: number; private readonly c: number;
  constructor(v: number, k: number, c: number) { this.v = this.to = v; this.k = k; this.c = c; }
  step(dt: number): number { for (let i = 0, n = Math.ceil(dt / .008), h = dt / n; i < n; i++) { this.s += ((this.to - this.v) * this.k - this.s * this.c) * h; this.v += this.s * h; } return this.v; }
  kick(s: number): void { this.s += s; }
  get still(): boolean { return Math.abs(this.s) < .002 && Math.abs(this.to - this.v) < .0005; }
}
/** Real animals give way much less than balls do. */
const SOFT = .5;
export interface Mood extends Omit<Around, 'held' | 'alone' | 'hour'> { /** Fewer movements: the user's setting of the system. */ calm: boolean }

export class Cat {
  readonly view: CatView; private raf = 0; private timer = 0; private last = 0; private t = Math.random() * 9;
  private pose: Pose = 'sit'; private steps: Step[] = []; private left = 0; private shown: Frame = REST.sit; private from: Frame = REST.sit; private blend = 1; private blendFor = 50; private busy = false; private loading = false;
  private readonly tall = new Spring(1, 520, 27); private readonly gx = new Spring(0, 90, 17); private readonly gy = new Spring(0, 90, 17); private readonly nod = new Spring(0, 130, 11); private readonly tilt = new Spring(0, 60, 12); private readonly swing = new Spring(0, 46, 3.4); private readonly tail = new Spring(0, 24, 4.2); private readonly earL = new Spring(0, 300, 15); private readonly earR = new Spring(0, 300, 15);
  private hopT = 0; private hopFor = 0; private hopUp = 0; private next = 2500; private lookFor = 0; private seen = true; private closed = false;
  private readonly stroke = createStroke(); private readonly tease = createTease(); private stroked = 0; private inBliss = false; private held = false;
  private mood: Mood = { letter: false, focus: 'none', playing: false, music: 0, calm: false }; private touched = performance.now(); private musicSince = performance.now();
  /** Last place of the pointer in window pixels. */ private ptr: { x: number; y: number; t: number } | null = null;
  constructor(view: CatView, start: Pose = 'sit') { this.view = view; this.pose = start; this.shown = this.from = REST[start]; }
  static async open(canvas: HTMLCanvasElement, who: string): Promise<Cat> { const view = await CatView.open(canvas, who); await view.need('sit'); const cat = new Cat(view); cat.go(); return cat; }

  // ── what goes on around it ──────────────────────────────────────────────
  tell(m: Partial<Mood>): void { const was = this.mood; this.mood = { ...was, ...m }; if (this.mood.playing && !was.playing) this.musicSince = performance.now(); if (this.mood.focus !== was.focus || this.mood.letter !== was.letter) this.touched = performance.now(); this.wake(); }
  /** The day's work is done: it jumps for joy, then goes on with what it was at. */
  cheer(): void { this.touched = performance.now(); this.act('cheer'); }
  private get fond(): Act { return this.view.dog ? LYING.wag : LYING.knead; }
  get stands(): Pose { return this.pose; }
  /** Where the hand holds it, on the canvas, as shares of its width. */
  get nape(): [number, number] { const [x, y] = this.view.book.rigs.held?.nape ?? [.5, .06]; return [x, y + ROOM]; }
  private around(): Around { const now = performance.now(), d = new Date(); return { ...this.mood, music: now - this.musicSince, held: this.held, alone: now - this.touched, hour: d.getHours() + d.getMinutes() / 60 }; }
  /** The beat of the music, 0…1. */
  beat(v: number): void { if (this.mood.calm || (this.pose !== 'phones' && this.pose !== 'loafphones') || this.steps.length > 6) return; this.nod.kick(.16 * v); this.tilt.kick((Math.sin(this.t * .7) > 0 ? .28 : -.28) * v); }

  // ── the hand ────────────────────────────────────────────────────────────
  /** Part of the canvas cell under a window point. */
  private cell(x: number, y: number): [number, number] { const r = this.view.canvas.getBoundingClientRect(), side = r.width; return [(x - r.left) / side, (y - r.top) / side - ROOM]; }
  over(x: number, y: number): boolean { const [u, v] = this.cell(x, y); return this.view.fur(this.shown, u, v); }
  /** Wherever the pointer is, on the cat or far away. */
  point(x: number, y: number, now = performance.now()): void {
    const was = this.ptr; this.ptr = { x, y, t: now }; if (was && Math.hypot(x - was.x, y - was.y) < .5) return; const [u, v] = this.cell(x, y), over = this.over(x, y);
    if (this.held) return; if (u > -.6 && u < 1.6 && v > -.6 && v < 1.6) { if (this.pose !== 'curl') this.touched = now; this.lookFor = now + 6000; this.wake(); }
    if (this.stroke.move(x, y, now, over && v < .8)) { this.stroked ||= now; this.petted(now); }
    else if (this.tease(x, now, !over && u > -.3 && u < 1.3 && v > .45 && v < 1.35) && this.mood.focus !== 'focus' && (this.pose === 'sit' || this.pose === 'loaf') && !this.busy) { this.touched = now; this.act('hunt'); }
  }
  private petted(now: number): void {
    if (this.pose === 'curl') { if (!this.busy) { this.play(PEEK); this.earL.kick(9); } return; } this.touched = now;
    if (this.inBliss || this.busy) return; this.inBliss = true;
    if (this.pose === 'sit') this.play(ACTS.bliss, BLISS); else { this.play(smile(this.pose, 400), [REST[this.pose][0], this.pose === 'read' ? 5 : 3]); this.nod.to = -.004; this.tilt.to = -.055; }
  }
  private enough(): void {
    this.inBliss = false; const long = performance.now() - this.stroked > 5200; this.stroked = 0; this.stroke.end(); this.nod.to = 0; this.tilt.to = 0; this.busy = false;
    if (this.pose === 'sit') { if (long && !this.mood.calm) { this.play([...ACTS.blissOut, ...way('sit', 'loaf'), ...this.fond], undefined, 'loaf'); return; } this.play(ACTS.blissOut); } else this.play(this.pose === 'read' ? [] : [{ f: [REST[this.pose][0], 1], ms: 50 }]);
  }
  /** One press. Answers what became of it. */
  tap(): 'letter' | 'woke' | 'hello' {
    this.touched = performance.now(); if (this.pose === 'letter') { this.tall.kick(-.9); return 'letter'; }
    if (this.pose === 'curl') { this.busy = false; this.play([...way('curl', 'sit'), ...ACTS.bow], undefined, 'sit'); return 'woke'; }
    this.busy = false; this.inBliss = false; if (this.pose === 'sit' && !this.steps.some((s) => s.f[0] === 'wave')) this.act('wave'); else { this.tall.kick(-1.1); this.earL.kick(8); this.earR.kick(8); this.play(smile(this.pose, 700)); } return 'hello';
  }
  lift(): void { this.held = true; this.inBliss = false; this.stroke.end(); this.stroked = 0; this.busy = true; this.steps = []; this.pose = 'held'; void this.view.need('held').then(() => { if (this.held) this.set(REST.held, 60); }); void this.view.need('lie'); this.tall.kick(1.6); this.swing.v = 0; this.wake(); }
  /** Moved while held: how far, in pixels, since the last time. */
  carry(dx: number, dy: number): void { this.swing.kick(Math.max(-1.6, Math.min(1.6, dx * .055))); this.tall.kick(Math.max(-.5, Math.min(.5, dy * .012))); }
  drop(): void { if (!this.held) return; this.held = false; this.touched = performance.now(); this.busy = false; this.swing.to = 0; const to = wants(this.around()); this.play(way('held', to), undefined, to); }

  // ── doing things ────────────────────────────────────────────────────────
  act(a: Whim): void {
    const p = this.pose; if (a === 'ear') { (Math.random() < .5 ? this.earL : this.earR).kick(11); return; } if (a === 'look') { this.lookFor = 0; this.gx.to = (Math.random() < .5 ? -1 : 1) * (.5 + Math.random() * .5); this.gy.to = -.3 + Math.random() * .5; this.glance = performance.now() + 1300 + Math.random() * 1500; return; }
    if (a === 'blink') this.play(blink(p)); else if (a === 'drowse') this.play(drowse(p)); else if (a === 'smile') this.play(smile(p, 1500)); else if (a === 'page') { if (p === 'read') this.play(PAGE); } else if (a === 'peek') { if (p === 'curl') this.play(PEEK); } else if (a === 'knead') { if (p === 'loaf') this.play(this.fond); }
    else if (p === 'held' || this.held) return; else if (p === 'sit') { this.busy = true; this.play(ACTS[a]); } else { this.busy = true; this.play([...way(p, 'sit'), ...ACTS[a]], undefined, 'sit'); }
  }
  private glance = 0; private hold: Frame | null = null;
  /** Steps are only begun once all their drawings are there. */
  private play(a: Act, hold?: Frame, end?: Pose): void {
    this.view.keep = new Set([...needs(a), ...(hold ? [hold[0]] : []), REST[end ?? this.pose][0], this.shown[0]]); const go = () => { this.loading = false; if (this.closed || (this.held && end !== 'held')) return; this.steps = [...a]; this.left = 0; this.hold = hold ?? null; if (end) this.pose = end; this.wake(); }, all = [...new Set([...needs(a), ...(hold ? [hold[0]] : []), REST[end ?? this.pose][0]])].filter((n) => !this.view.has(n));
    if (!all.length) { for (const n of needs(a)) void this.view.need(n); go(); } else { this.loading = true; void Promise.all(all.map((n) => this.view.need(n))).then((ok) => { if (ok.every(Boolean)) go(); else { this.loading = false; this.busy = false; } }); }
  }
  private set(f: Frame, over: number): void { if (f[0] === this.shown[0] && f[1] === this.shown[1]) return; this.from = this.shown; this.shown = f; this.blend = 0; this.blendFor = over; }
  private advance(ms: number): void {
    this.left -= ms; while (this.left <= 0) {
      const s = this.steps.shift(); if (!s) { this.busy = false; this.left = 0; this.tall.to = 1; if (this.held) return; this.set(this.hold ?? REST[this.pose], 22); return; }
      const jump = s.f[0] !== this.shown[0]; this.set(s.f, jump ? 34 : s.ms < 100 ? 1 : 22); this.left += s.ms; this.tall.to = 1 - (this.mood.calm ? 0 : (s.press ?? 0) * SOFT); if (s.hop && !this.mood.calm) { this.hopUp = s.hop; this.hopFor = s.ms; this.hopT = 0; }
    }
  }

  // ── time ────────────────────────────────────────────────────────────────
  /** Seen or not: a hidden window does nothing at all. */
  show(on: boolean): void { this.seen = on; if (on) { this.last = performance.now(); this.wake(); } else { cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.raf = this.timer = 0; } }
  private go(): void { this.last = performance.now(); this.wake(); }
  private wake(): void { if (this.closed || !this.seen || this.raf) return; clearTimeout(this.timer); this.timer = 0; this.raf = requestAnimationFrame(this.tick); }
  private readonly tick = (now: number): void => {
    this.raf = 0; if (this.closed || !this.seen) return; const ms = Math.min(80, Math.max(0, now - this.last)), dt = ms / 1000; this.last = now; this.t += dt; this.live(now, ms); this.paint(now, dt, ms);
    // Full pace only while something moves that the eye follows; breathing is content with thirty, sleep with fifteen.
    if (this.raf) return; // an act that began just now has asked for the next frame itself; a second request would run on beside it for ever
    const quick = this.steps.length > 0 || this.held || this.blend < 1 || !this.tall.still || !this.nod.still || !this.swing.still || this.hopFor > 0 || !this.gx.still || this.inBliss; if (quick) this.raf = requestAnimationFrame(this.tick); else this.timer = window.setTimeout(() => { this.timer = 0; this.wake(); }, this.pose === 'curl' ? 60 : 26);
  };
  private live(now: number, ms: number): void {
    if (this.inBliss && !this.stroke.lasts(now)) this.enough();
    this.advanceIf(ms); if (this.held || this.busy || this.loading || this.inBliss) return; const a = this.around(), to = wants(a);
    if (to !== this.pose && !this.steps.length) { this.busy = true; this.next = 3000; this.play([...(this.pose === 'read' && a.letter ? ([...way('read', 'sit'), ...ACTS.cheer, ...way('sit', to)] as Act) : way(this.pose, to))], undefined, to); return; }
    if (this.steps.length) return; this.next -= ms; if (this.next > 0) return; const w = whim(this.pose, a, [Math.random(), Math.random()]); this.next = w.next; if (!(this.mood.calm && w.do !== 'blink' && w.do !== 'ear')) this.act(w.do);
  }
  private advanceIf(ms: number): void { if (this.steps.length || this.left > 0) this.advance(ms); else this.set(this.held ? REST.held : this.hold ?? REST[this.pose], 22); }
  private paint(now: number, dt: number, ms: number): void {
    const p = this.pose, eyes = this.shown[0] === 'sit' || this.shown[0] === 'phones' || this.shown[0] === 'letter' || this.shown[0] === 'loaf' || this.shown[0] === 'loafphones' || this.shown[0] === 'held' || this.shown[0] === 'hunt';
    if (now < this.glance) { /* it looks at something only it can see */ } else if (this.ptr && now < this.lookFor) { const r = this.view.canvas.getBoundingClientRect(), dx = this.ptr.x - (r.left + r.width * .5), dy = this.ptr.y - (r.top + r.width * (ROOM + .36)), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 150); this.gx.to = dx / d * k; this.gy.to = dy / d * k; } else { this.gx.to = 0; this.gy.to = 0; }
    const gx = this.gx.step(dt), gy = this.gy.step(dt), tall = this.tall.step(dt), nod = this.nod.step(dt), tilt = this.tilt.step(dt), swing = this.swing.step(dt), asleep = p === 'curl', free = !this.steps.length && !this.held;
    if (Math.random() < dt * (p === 'sit' ? .5 : .22)) this.tail.kick((Math.random() - .3) * 5); const tail = this.tail.step(dt), earL = this.earL.step(dt), earR = this.earR.step(dt);
    if (this.hopFor > 0) { this.hopT += ms; if (this.hopT >= this.hopFor) this.hopFor = 0; } const u = this.hopFor > 0 ? this.hopT / this.hopFor : 0, up = this.hopFor > 0 ? 4 * u * (1 - u) * this.hopUp : 0; this.blend = Math.min(1, this.blend + ms / this.blendFor);
    const slow = asleep ? .32 : p === 'read' || p === 'loaf' ? .24 : .27, b = Math.sin(this.t * Math.PI * 2 * slow), breath = (b + .22 * Math.sin(this.t * Math.PI * 4 * slow)) * (asleep ? 1.25 : .8), purr = this.inBliss && !this.mood.calm ? Math.sin(this.t * 2 * Math.PI * 4.6) * .22 : 0, look = eyes && free ? 1 : eyes ? .5 : 0;
    const k: Bend = { ...STILL, tall, up, swing, breath: breath + purr, turn: gx * .035 * look + tilt, dx: gx * .009 * look, dy: gy * .006 * look + nod + (asleep ? 0 : .0016 * b), gazeX: gx * .0095 * look, gazeY: gy * .0075 * look, earL, earR, tail: tail + Math.sin(this.t * 1.1) * .35 + (this.inBliss ? Math.sin(this.t * 5) * .5 : 0), sway: p === 'phones' && free ? Math.sin(this.t * .9) * .006 : 0 }, hang = this.view.book.rigs[this.shown[0]]?.hang ?? 0; if (hang) { const air = Math.sin(this.t * 1.15) + .5 * Math.sin(this.t * 2.6 + 1); k.earL += air * hang; k.earR -= air * hang * .9 + gx * hang * 1.5; }
    this.view.draw(this.from, this.shown, this.blend, k, [0, -ROOM, 1, 1 + ROOM]);
  }
  close(): void { this.closed = true; cancelAnimationFrame(this.raf); clearTimeout(this.timer); this.view.close(); }
}
