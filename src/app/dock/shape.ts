// The form of the glass: how wide it lies and how far it opens. Pure sums, tested in node.
import { sideOf } from '../../scene/area.ts';
/** Height at rest and open, the air under it, the round of its corners. In window pixels, like everything here. */
export const REST = 52, OPEN = 104, FOOT = 12, ROUND = 21;
/** Where one sits down to work it is a storey higher: there stands what this stretch is for (src/focus/Slip.tsx). */
export const LOFT = 54;
/** Middle of the row of buttons, from the lower edge of the window. It never changes: what the hand is going for stays where it is. Above it the times, and the line of the song. */
export const ROW = FOOT + REST / 2, TIMES = FOOT + 57, LINE = FOOT + 75;
/** The one edge sleeve, time and line stand on, seen from the end of the glass; where the words begin; the radius of the bead under the play button. */
export const PAD = 13, WORDS = PAD + 36 + 14, BEAD = 19;
/** From the play button outwards: to the far side of the button beside it, and the air after that; on the left the words end a little before it. */
export const NEXT = 64, AIR = 9, NEAR = 6;
/** A button; the heart with the air before it; the button of the volume with the air after its line; what closes the right end; the moon with its minutes. */
const KEY = 36, HEART = 4 + KEY, LOUD = 34 + 14, END = 6;
export const MOON = 50;
/** With nothing on there is no 「上一首」: the words end at this distance from the bead. At rest: between the bead and the line, the line and the time, the time and the end. */
const BEFORE = 17;
export const THREAD = 16, TILL = 6, LAST = 16;
/** The line of the volume: never longer, and shorter it is not there at all. The line of the song at rest is never shorter than this. */
const LONG = 84, SHORT = 40, THIN = 72;
/** With less than this before somebody who sleeps the glass takes all of it, as under the paper; shorter than the second it cannot be. */
const ROOMY = 560, LEAST = 466;
/** Under that row a name has room for six signs, also if it is shorter: the next song's stands whole while the hand holds the button in its place, and from song to song the button does not move. Beside the settings in a small window the line of the volume goes before such a name is cut, and if that is not enough the moon: 接下来 next to it says the same. */
const NAME = 86;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Slip { x: number; w: number }
/** Where the glass lies while a hand is on it: a panel that opens pushes the picture aside, but the glass only as far as the panel reaches. `was`: where it lay when the hand came. */
export const stays = (was: Slip | undefined, now: Slip, free: number): Slip => (was && was.w <= free - 24 ? { x: Math.min(was.x, free - 12 - was.w), w: was.w } : now);

export interface Need {
  /** The window. */ w: number; /** A panel is open, or how much of the window it takes. */ beside: boolean | number; open: boolean;
  /** The listening room: the song stands on the wall already. */ wall: boolean;
  /** Nothing is on. */ bare: boolean;
  /** Width of title and artist as they are written. */ text: number;
  /** Where the play button stood when the hand came: it stays there while the hand does, whatever song comes next. */ stay?: number;
  /** Width of what stands at the right end at rest: the time, and the moon with its minutes. */ tail: number;
  /** The music is going to stop: open, the moon has a button. */ moon?: boolean;
  /** Where one sits down to work: the place of the glass, and how long the row over the song needs it. The same whether something is on or not. */ slip?: Slip;
  /** Somebody sleeps from here on: beside a panel the glass ends before that. */ until?: number;
}
export interface Form {
  /** The play button. */ cx: number; /** How far the glass goes to the left and to the right of it. The song begins at its left end. */ l: number; r: number; h: number;
  /** Room for the words. */ text: number; heart: boolean; moon: boolean; /** Length of the line of the volume, 0: only its button. */ loud: number;
}

/** It opens upwards and nowhere else: sleeve and name lie where they lay, 「上一首」 comes into the room that is kept for it between them and the button, the heart after 「下一首」. So nothing makes way under a hand, wherever it comes from.
 *  Only where the song stands on the wall and nothing but the button lies here does it also grow to both sides, evenly. */
export function formOf(n: Need): Form {
  const free = n.w - sideOf(n.beside), hi = n.until == null || n.slip ? free - 14 : Math.min(free - 14, Math.max(14 + LEAST, n.until - 10)); if (hi < free - 14 && hi - 14 < ROOMY) n = { ...n, slip: { x: 14, w: hi - 14 } };
  const lo = n.slip?.x ?? 14, song = !n.wall && !n.bare, core = NEXT + AIR + (song ? HEART : 0) + LOUD + KEY + END, spare = n.slip || !song ? Infinity : hi - lo - WORDS - NEXT - NEAR - core - NAME, moon = !!n.moon && !n.bare && spare >= MOON, side = core + (moon ? MOON : 0), still = BEAD + THREAD + TILL + n.tail + LAST; // `side`: the right part without the line of the volume, `still`: the same at rest without the line of the song, `spare`: what a name of six signs leaves
  const l0 = (t: number) => (n.wall ? BEAD + 12 : WORDS + t + (n.bare && !n.slip ? BEFORE + BEAD : NEXT + NEAR)), grows = n.wall ? 8 + NEXT - BEAD - 12 : 0, wide = n.slip && !n.wall ? n.slip.w : 0; // under that row there is only so much: the line of the song and that of the volume get shorter for a longer name, and where there is very little the name comes before the volume. Elsewhere it goes by the window, not by what a panel leaves of it: whoever opens the panel from the glass can close it with a second click
  const usual = Math.max(side + (spare - side + core < SHORT + 8 ? 0 : clamp(n.w * .036, SHORT + 8, 64)) - grows, still + (n.wall ? 112 : THIN)), most = wide ? wide - l0(0) - Math.max(side + (wide < 500 ? 0 : SHORT), still + THIN) : Math.min(clamp(free * .16, 132, 260), hi - lo - l0(0) - (n.bare ? side - NEXT + BEAD + LONG : usual)), keep = !wide ? n.text : n.stay != null ? n.stay - lo - l0(0) : Math.max(n.text, NAME), text = n.wall ? 0 : clamp(keep, 30, most);
  const r0 = wide ? wide - l0(text) : n.bare ? BEAD + (n.tail ? THREAD - 2 + n.tail + LAST : n.wall ? 12 : 15) : usual, l1 = l0(text) + (n.bare ? 0 : grows), lone = side - NEXT - AIR + BEAD + 14, mid = (l0(text) - r0) / 2, r1 = wide ? r0 : n.bare ? lone + 64 : r0 + grows, air = r1 - (n.bare ? lone : side); // `lone`: the right part when nothing is on, `mid`: from the middle of the glass at rest to the button
  const cx = wide ? lo + l1 : clamp(n.stay ?? free / 2 + mid, lo + l1, Math.max(lo + l1, hi - Math.max(r0, r1))), l = n.open ? l1 : l0(text), r = n.open ? r1 : r0;
  return { cx, l, r, h: n.open && !n.bare ? OPEN : REST, text, heart: song, moon, loud: air < SHORT ? 0 : Math.min(n.bare ? 64 : LONG, air) }; // the line of the volume is as long before one sees it: it does not push its button aside while it comes
}

/** Something that moves like a thing with weight: `k` how hard it is pulled, `z` how soon it comes to rest (1: without swinging). */
export class Spring {
  v = 0; x: number; to: number; k: number; z: number;
  constructor(x: number, k: number, z: number) { this.x = this.to = x; this.k = k; this.z = z; }
  step(dt: number): boolean {
    if (this.x === this.to && !this.v) return false; const c = 2 * this.z * Math.sqrt(this.k), n = Math.max(1, Math.ceil(dt / .006)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((this.to - this.x) * this.k - this.v * c) * h; this.x += this.v * h; }
    if (Math.abs(this.to - this.x) < .004 * Math.max(1, Math.abs(this.to)) * .1 + .0008 && Math.abs(this.v) < .02) { this.x = this.to; this.v = 0; } return true;
  }
  set(x: number): void { this.x = this.to = x; this.v = 0; }
}
