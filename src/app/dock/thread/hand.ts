// What a room needs to say to draw its own line, and the few strokes all of them share.
import type { Light } from '../../../stage/types.ts';
import type { Stuff } from './cord.ts';

export interface Look {
  g: CanvasRenderingContext2D;
  /** Left end of what is drawn; where the song begins and ends; where the traveller stands. In pixels of the box. */
  edge: number; x0: number; x1: number; p: number;
  /** Height of the line at x with every pull and wave in it, and its slope there. */
  at(x: number): number; tilt(x: number): number;
  /** Size of whoever travels: 1 on the short line at rest, a little more on the open one. `wide` says which, 0…1. */
  k: number; wide: number;
  /** Seconds, and since the last picture. Pixels a second the traveller moves (by hand, when a place is chosen). */
  t: number; dt: number; speed: number;
  /** 0 the music rests … 1 it plays, never abruptly. */
  go: number; beat: number; loud: number;
  /** 0…1: the traveller is held; how near the finger is that lies over the line at x. */
  held: number; near(x: number): number;
  /** The song's own numbers, always the same for one song. Its length in seconds. */
  own(i: number): number; len: number; id: string;
  /** Light in the rooms; snow and wind outside; how the flame of the room burns (−1…1). */
  light: Light; snow: number; wind: number; flame: number; calm: boolean; /** Snow lies: 0 none … 1 all of it. It comes and goes as slowly as in the rooms. */ white: number;
  /** Pixels of the screen in one of the window. */
  d: number;
}
/** One way to draw the line. `still` is what stays: the way ahead and the way behind. `live` is who travels on it and what comes off. */
export interface Hand {
  stuff: Stuff;
  /** How far the line lies under the middle of its box, so that line and traveller together stand in the middle. */
  low: number;
  /** Room to the left of the song's beginning, where the traveller stands when it begins; how far the traveller reaches to both sides and up, for the time over it. */
  lead?: number; body: [left: number, right: number, up: number]; /** How far the time stands over the line elsewhere, if there is something in its way. */ air?: number; /** Where the time stands beside the traveller instead of over it. */ aside?: number;
  /** How far its path runs off the line at x. */ path?(l: Look, x: number): number;
  still(l: Look): void; live(l: Look): void; /** It moves with the music: `beat` and `loud` are read for it. */ hears?: true; /** In winter snow lies on it: it is drawn again while `white` changes. */ winter?: true;
  /** Milliseconds until it looks different by itself. Infinity: only when the song has moved. */
  next(l: Look): number;
  /** Light it gives to the glass round it: how much, which colour, and where, seen from the point on the line. */
  glow?(l: Look): { k: number; rgb: [number, number, number]; x?: number; y?: number };
  /** Its paintings are fetched, for this many pixels of the screen in one of the window. */
  ready?(d: number, then: () => void): void;
  /** The line has become longer or shorter without the song going on: its place lies at `p` now, not at `was`. What it remembers in pixels goes along; `k`: new length by old. */
  carry?(was: number, p: number, k: number): void;
  /** Anything it remembers is forgotten: another song, another room. */
  anew?(): void;
}
export const CREAM = '248, 238, 220', GOLD = '243, 201, 135', CUT = 'rgba(22, 12, 5, .5)';
export const TAU = Math.PI * 2, mix = (a: number, b: number, k: number) => a + (b - a) * k, hold = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x: number) => { const k = hold(x); return k * k * (3 - 2 * k); };
/** To a whole pixel of the screen: small paintings stay sharp while they creep. */
export const snap = (x: number, d: number): number => Math.round(x * d) / d;

/** The line itself from a to b, `down` below its middle. */
export function run(l: Look, a: number, b: number, down = 0, step = 4): void { const { g } = l; if (b <= a) return; g.moveTo(a, l.at(a) + down); for (let x = a + step; x < b; x += step) g.lineTo(x, l.at(x) + down); g.lineTo(b, l.at(b) + down); }
/** A fine line cut into the glass: a trace of shadow under it, and it runs out softly at its far end if `out` says so. */
export function thread(l: Look, a: number, b: number, tone: string, alpha: number, width: number, out = 0): void {
  if (b - a < .1) return; const { g } = l; g.lineCap = 'round'; let ink: string | CanvasGradient = `rgba(${tone}, ${alpha})`, under: string | CanvasGradient = `rgba(22, 12, 5, ${.5 * Math.min(1, alpha + .25)})`;
  if (out) { const s = Math.min(b - a, 36), fade = (c: string, k: number) => { const f = g.createLinearGradient(b - s, 0, b, 0); f.addColorStop(0, `rgba(${c}, ${k})`); f.addColorStop(1, `rgba(${c}, ${k * (1 - out)})`); return f; }; ink = fade(tone, alpha); under = fade('22, 12, 5', .5 * Math.min(1, alpha + .25)); }
  g.strokeStyle = under; g.lineWidth = width + .6; g.beginPath(); run(l, a, b, .7); g.stroke(); g.strokeStyle = ink; g.lineWidth = width; g.beginPath(); run(l, a, b); g.stroke();
}

/** Things that fly off and are gone in a moment: sparks, steam, snow. A fixed number, reused. */
export interface Bit { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; seed: number }
export class Bits {
  readonly all: Bit[]; private next = 0; /** How many are still there. */ some = 0;
  constructor(n: number) { this.all = Array.from({ length: n }, () => ({ x: 0, y: 0, vx: 0, vy: 0, age: 1, life: 0, size: 1, seed: 0 })); }
  add(x: number, y: number, vx: number, vy: number, life: number, size: number): void { const b = this.all[this.next]; this.next = (this.next + 1) % this.all.length; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.age = 0; b.life = life; b.size = size; b.seed = Math.random(); this.some++; }
  move(dt: number, fall: number, drag: number): void { const k = Math.exp(-dt * drag); this.some = 0; for (const b of this.all) { if (b.age >= b.life) continue; this.some++; b.age += dt; b.vy = b.vy * k + fall * dt; b.vx *= k; b.x += b.vx * dt; b.y += b.vy * dt; } }
  each(f: (b: Bit, k: number) => void): void { for (const b of this.all) if (b.age < b.life) f(b, b.age / b.life); }
  /** All of them, with what they come from. */
  shift(by: number): void { for (const b of this.all) b.x += by; }
  clear(): void { for (const b of this.all) b.life = 0; this.some = 0; }
}
/** A soft round breath of one colour, kept as a picture: steam, a spark's own light. */
export function puff(r: number, g_: number, b: number): (g: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) => void {
  let c: HTMLCanvasElement | null = null; const make = () => { c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d')!, f = g.createRadialGradient(24, 24, 1, 24, 24, 24), t = `${r}, ${g_}, ${b}`; f.addColorStop(0, `rgba(${t}, .9)`); f.addColorStop(.4, `rgba(${t}, .46)`); f.addColorStop(1, `rgba(${t}, 0)`); g.fillStyle = f; g.fillRect(0, 0, 48, 48); return c; };
  return (g, x, y, r, a) => { if (a <= .004) return; const was = g.globalAlpha; g.globalAlpha = was * hold(a); g.drawImage(c ?? make(), x - r, y - r, r * 2, r * 2); g.globalAlpha = was; };
}
