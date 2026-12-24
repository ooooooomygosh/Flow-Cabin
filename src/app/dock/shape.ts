// The form of the glass: how wide it lies, how far it opens, where it parts. Pure sums, tested in node.
/** Height at rest and open, the air under it, the round of its corners. In window pixels, like everything here. */
export const REST = 52, OPEN = 104, FOOT = 12, ROUND = 21;
/** Middle of the row of buttons, from the lower edge of the window. It never changes: what the hand is going for stays where it is. Above it the times, and the line of the song. */
export const ROW = FOOT + REST / 2, TIMES = FOOT + 57, LINE = FOOT + 75;
/** The one edge sleeve, time and line stand on, seen from the end of the glass; where the words begin; the radius of the bead under the play button. */
export const PAD = 13, WORDS = PAD + 36 + 14, BEAD = 19;
/** Room around the things in the part that comes off, and the air between the two parts. */
export const EDGE = 7, GAP = 10;
/** From the play button outwards: to the far side of the button beside it, and the air after that. */
export const NEXT = 64, AIR = 9;
/** A button; the heart with the air after it; the button of the volume with the air after its line; what closes the right end. */
const KEY = 36, HEART = 2 + 34 + 8, LOUD = 34 + 14, END = 6;
/** At rest: between the words and the bead, the bead and the line, the line and the time, the time and the end. */
const BEFORE = 17;
export const THREAD = 16, TILL = 6, LAST = 16;
/** The line of the volume: never longer, and shorter it is not there at all. The line of the song at rest is never shorter than this. */
const LONG = 84, SHORT = 40, THIN = 72;
/** A thing with its word under it: as wide as this if there is room, and what it needs. */
const CELL = 50, TIGHT = 44;
/** With less than this before somebody who sleeps the glass takes all of it, as under the paper; shorter than the second it cannot be. */
const ROOMY = 560, LEAST = 466;
/** Under the paper a name has room for six signs, also if it is shorter: the next song's stands whole while the hand holds the button in its place, and from song to song the button does not move. */
const NAME = 86;
const PANEL = 372, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface Slip { x: number; w: number }
/** Where the glass takes the slip of paper to be while a hand is on it: a panel that opens pushes the picture aside, but whoever opened it from the glass can close it with a second click. `was`: where it lay when the hand came. */
export const stays = (was: Slip | undefined, now: Slip, free: number): Slip => (was && was.w === now.w && was.x + was.w <= free + 6 ? { x: Math.min(was.x, free - 12 - was.w), w: was.w } : now);

export interface Need {
  /** The window. */ w: number; beside: boolean; open: boolean; more: boolean;
  /** The listening room: the song stands on the wall already. */ wall: boolean;
  /** Nothing is on. */ bare: boolean;
  /** Width of title and artist as they are written. */ text: number;
  /** Where the play button stood when the hand came: it stays there while the hand does, whatever song comes next. */ stay?: number;
  /** The hand came for the song itself: that waits with making room for heart and 「上一首」 until the hand has gone on. */ kept?: boolean;
  /** Width of the time at the right end at rest, and of what runs beside the music, once it is open (0: nothing does). */ tail: number; run: number;
  /** The paper that lies over the glass on the desk: open, the glass is exactly as wide, and at rest, or when nothing is on, it lies under its middle. */ slip?: Slip;
  /** Somebody sleeps where the other part would come out. */ taken?: boolean; /** And from here on: beside a panel the glass ends before that. */ until?: number;
}
export interface Form {
  /** The play button. */ cx: number; /** How far the glass goes to the left and to the right of it. */ l: number; r: number; h: number; /** How far left of it the song begins: at the end of the glass, or where it lay at rest. */ sit: number;
  /** Width of the part that comes off, 0 while it is one piece. */ off: number;
  /** There is no room for a part beside it, or somebody sleeps there, as the cat does on the desk: then the row of buttons turns over, and nothing changes its place. */ turn: boolean;
  /** Where the things behind the three dots stand, seen from the play button, and how wide each is: the two that order the songs, unless they are there already or there are none, and three more. */ spots: number[]; cell: number;
  /** Room for the words. */ text: number; heart: boolean; /** Length of the line of the volume, 0: only its button. */ loud: number;
}

/** It opens evenly to both sides, so that at rest and open it has one middle, and nothing the hand is going for moves: not the play button when it opens, not the three dots when they are pressed. */
export function formOf(n: Need): Form {
  const free = n.w - (n.beside ? PANEL : 0), hi = n.until == null || n.slip ? free - 14 : Math.min(free - 14, Math.max(14 + LEAST, n.until - 10)); if (hi < free - 14 && hi - 14 < ROOMY) n = { ...n, slip: { x: 14, w: hi - 14 } };
  const lo = n.slip?.x ?? 14, side = NEXT + AIR + n.run + LOUD + KEY * 2 + END, still = BEAD + THREAD + TILL + n.tail + LAST; // `side`: the right part without the line of the volume, `still`: the same at rest without the line of the song
  const l0 = (t: number) => (n.wall ? BEAD + 12 : WORDS + t + BEFORE + BEAD), grows = n.wall ? 8 + 2 * KEY + AIR + NEXT - BEAD - 12 : HEART + NEXT - BEFORE - BEAD, wide = n.slip && !n.bare && !n.wall ? n.slip.w : 0; // under the paper there is only so much: the line of the song and that of the volume get shorter for a longer name, and where there is very little the name comes before the volume. Elsewhere it goes by the window, not by what a panel leaves of it: whoever opens the panel from the glass can close it with a second click
  const most = wide ? wide - l0(0) - grows - Math.max(side + (n.run || wide < 500 ? 0 : SHORT), still + THIN + grows) : Math.min(clamp(free * .16, 132, 260), hi - lo - l0(0) - (n.bare ? 0 : grows) - (n.bare ? side - NEXT + BEAD + LONG : Math.max(side + SHORT + 8, still + 120 + grows))), keep = !wide ? n.text : n.stay != null ? n.stay - lo - l0(0) - grows : Math.max(n.text, NAME), text = n.wall ? 0 : clamp(keep, 30, n.bare && n.slip ? Math.min(most, n.slip.w - 2 * (BEAD + 8 + KEY * 4 + END) - WORDS - BEFORE + 15) /* so that three things find room on its right when it turns over */ : most);
  const line = wide ? wide - (l0(text) + grows) - still - grows : Math.max(n.wall ? 112 : clamp(n.w * .1, 120, Math.max(120, Math.min(144, hi - lo - l0(text) - still - grows * 2))), side + SHORT + 8 - still - grows), r0 = n.bare ? BEAD + (n.tail ? THREAD - 2 + n.tail + LAST : n.wall ? 12 : 15) : still + line, l1 = l0(text) + (n.bare ? 0 : grows), lone = side - NEXT - AIR + BEAD + 14, mid = (l0(text) - r0) / 2, r1 = n.bare ? (n.slip ? Math.min(lone + 64, n.slip.w / 2 - mid) : lone + 64) : r0 + grows, air = r1 - (n.bare ? lone : side); // `lone`: the right part when nothing is on, `mid`: from the middle of the glass at rest to the button
  const cx = n.slip ? lo + (n.bare ? n.slip.w / 2 + mid : l1) : clamp(n.stay ?? free / 2 + mid, lo + l1, Math.max(lo + l1, hi - Math.max(r0, r1))), f: Form = { cx, l: l1, r: r1, sit: n.kept ? l0(text) : l1, h: n.bare ? REST : OPEN, off: 0, turn: false, spots: [], cell: CELL, text, heart: !n.wall && !n.bare, loud: air < SHORT ? 0 : Math.min(n.bare ? 64 : LONG, air) };
  if (!n.open) return { ...f, l: l0(text), r: r0, sit: l0(text), h: REST }; if (!n.more) return f;
  const first = n.wall || n.bare ? 0 : 2, last = 3, all = first + last, cell = Math.min(CELL, Math.floor((hi - cx - r1 - GAP - EDGE * 2) / all)); if (cell >= TIGHT && !n.bare && !n.slip && !n.taken) return { ...f, off: all * cell + EDGE * 2, cell, spots: Array.from({ length: all }, (_, i) => r1 + GAP + EDGE + i * cell) };
  // What orders the songs takes the place of the words, everything else that of the volume. Each group stands in the middle of its room.
  const a = [WORDS - 6 - l1, -NEXT], b = [n.bare ? BEAD + 8 : NEXT, r1 - KEY - END], c = Math.min(CELL, Math.floor((b[1] - b[0]) / last), first ? Math.floor((a[1] - a[0]) / first) : CELL), row = (k: number, [x0, x1]: number[]) => Array.from({ length: k }, (_, i) => Math.round((x0 + x1 - k * c) / 2) + i * c);
  return { ...f, turn: true, cell: c, spots: [...row(first, a), ...row(last, b)] };
}

/** Is this point of the window (`up` from its lower edge) on sleeve and words as they lie at rest, or on the edge around them, where a hand that is going for them comes in? */
export const onSong = (f: Form, x: number, up: number): boolean => f.heart && up < FOOT + REST + 8 && x > f.cx - WORDS - f.text - BEFORE - BEAD - 10 && x < f.cx - BEAD - BEFORE / 2;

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

/** The two parts as left and right edges, and how strongly they hold on to each other. `m` 0: one piece, 1: apart. The first keeps its place: the other grows out of its end, a neck forms between them and tears. */
export function parts(cx: number, l: number, r: number, off: number, m: number): { a: [number, number]; b: [number, number] | null; neck: number } {
  const a: [number, number] = [cx - l, cx + r]; if (m < .002 || off <= 0) return { a, b: null, neck: 0 }; const lap = ROUND * 2 + 4, to = a[1] + (off + GAP) * m, from = Math.max(a[1] - lap, to - off), o = a[1] - from; // how far they still lie in each other
  return { a, b: [from, to], neck: 28 * (o > 0 ? (1 - Math.min(1, o / lap)) ** 1.5 : Math.max(0, 1 - (o / GAP) ** 2)) };
}
