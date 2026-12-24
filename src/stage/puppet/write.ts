// What she writes. A small stock of characters in a quick hand, each a few strokes in the order one writes them; where they stand on the page; and the way the nib takes
// over them. The ink is what the nib has touched, nothing else.
import { clamp, mix, reach } from './solve.ts';

/** Strokes in a square of 100, as she sees it: x to the right, y down. */
type Glyph = readonly (readonly number[])[];
const G = (s: string): Glyph => s.split('/').map((k) => k.trim().split(/[ ,]+/).map(Number));
export const GLYPHS: readonly Glyph[] = [
  G('10,48 40,44 90,40'), // 一
  G('22,26 48,24 74,20/10,74 44,72 92,66'), // 二
  G('8,40 46,36 90,30/50,8 49,50 47,94'), // 十
  G('10,36 48,32 88,26/50,8 44,44 12,90/48,42 62,66 92,88'), // 大
  G('50,8 42,46 10,90/46,36 62,64 94,88'), // 人
  G('18,30 82,26 76,56/50,8 49,52 48,96/20,30 26,58 74,56'), // 中
  G('24,14 22,54 26,88/24,16 74,12 76,88 66,84/28,50 72,47/27,84 72,82'), // 日
  G('30,12 28,54 10,92/30,14 72,10 72,90 58,80/32,38 70,35/31,60 70,57'), // 月
  G('8,40 88,32/50,8 49,94 38,82/46,42 32,66 10,82/52,40 68,62 92,78'), // 木
  G('50,8 49,92 36,80/14,40 36,38 12,80/82,26 56,46 92,86'), // 水
  G('24,22 38,30/14,48 30,46 28,78 40,70/44,40 90,34/68,10 67,92'), // 计
  G('48,8 54,18/12,30 88,24/34,32 20,60/40,46 70,42 40,64 82,62 46,92'), // 字
  G('28,12 14,40/20,34 78,28/48,12 46,66 46,94/14,60 90,54'), // 生
  G('50,8 44,20/20,24 18,90/22,26 80,22 78,88 66,84/38,42 62,40 60,66 38,68'), // 向
  G('10,30 90,24/44,10 34,50 8,86/36,50 72,46 70,82 36,84 36,52'), // 石
  G('24,10 12,44/22,34 21,92/52,10 40,38/46,30 88,26/66,30 64,92/48,56 86,52'), // 作
  G('16,18 26,28/8,44 22,52/10,88 30,62/42,34 88,28/64,10 62,62/40,62 90,56'), // 法
  G('30,8 12,44/14,42 44,38 20,72/16,74 46,66/56,20 88,16 58,48 90,46 62,84'), // 给
  G('12,28 86,22/50,8 48,52/20,52 78,46/22,52 26,88 74,86 78,48'), // 古
  G('20,14 18,58/20,16 76,12 74,54 22,56/50,14 49,92/8,74 92,68'), // 里
  G('26,10 34,20/70,8 60,20/12,34 88,28/48,34 34,64 8,90/20,58 76,52 52,76 86,92'), // 美
  G('46,6 12,40/44,12 90,40/30,46 70,43/50,44 49,86/16,88 86,84'), // 金
  G('12,20 20,30/10,50 26,48 20,78/14,86 46,92 92,90/42,16 82,12/62,14 60,70/40,42 86,38'), // 过
  G('18,16 84,12/50,14 48,46/14,48 88,42/36,48 28,74 10,88/58,46 58,82 90,84 88,70'), // 元
  G('10,24 44,20/28,8 26,90/10,60 44,48/54,18 90,14 72,52/52,30 70,60 94,90/66,54 48,88'), // 报
  G('22,12 14,32/16,30 46,26/30,28 28,88/12,56 46,50/58,14 56,60 50,90/58,16 88,12 86,84 94,80'), // 机
  G('48,6 14,34/20,32 78,28/50,30 48,56/10,58 90,52/30,64 18,86/64,62 84,82'), // 余
  G('30,10 10,56/26,32 24,92/48,24 90,20/70,8 68,58/44,60 92,54/58,68 70,84'), // 付
  G('14,24 88,18/48,8 40,52 10,90/44,40 78,38 70,82 58,78'), // 方
  G('50,6 46,24/16,26 86,20/44,26 20,56/42,40 78,36 28,92/40,54 88,90'), // 文
  G('12,22 40,18 22,44/24,42 42,46 14,86/60,10 52,40/54,30 90,26/72,28 66,64 44,92/70,56 94,90'), // 欢
  G('16,30 32,28 30,60 16,62 16,32/46,20 88,16/68,18 66,92 54,84/44,48 90,42'), // 叶
  G('50,8 48,48/18,28 22,50 78,46 82,24/28,62 74,58/48,60 46,88/14,90 88,86'), // 出
  G('24,14 40,20/12,36 84,28 60,54/48,40 46,92 34,84/10,64 88,56'), // 子
  G('36,8 8,46/30,22 82,18 40,60/44,34 56,42/38,58 10,76/30,72 82,66 24,96'), // 多
  G('30,16 20,46/62,10 78,34/16,54 70,50 60,90 48,84/42,52 36,74 12,92'), // 分
];

// ── the page ───────────────────────────────────────────────────────────────
/** The ruled lines of the page under her pen, read off the painting: heights at a row of places, of the one nearest to us and of the ninth, and how far a line runs. She sits opposite, so her lines run from right to left for us and what she writes stands on its head. */
export interface Page { at: readonly number[]; near: readonly number[]; far: readonly number[]; from: number; to: number }
export const PAGE: Page = { at: [800, 830, 860, 890, 920, 945, 960, 972, 984], near: [785.8, 785.2, 784.2, 782.9, 781.6, 781.3, 782, 783.9, 787.5], far: [759.6, 759.2, 758.6, 758, 757, 756.1, 756, 756.1, 757.5], from: 972, to: 858 };
function along(AT: readonly number[], v: readonly number[], x: number): number { let i = 0; while (i < AT.length - 2 && x > AT[i + 1]) i++; const p = (n: number) => v[Math.max(0, Math.min(v.length - 1, n))], t = clamp((x - AT[i]) / (AT[i + 1] - AT[i])), a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }
/** Height on the picture of the middle of written line `n`: she uses every second ruled line. */
export const lineY = (n: number, x: number, p: Page = PAGE): number => mix(along(p.at, p.near, x), along(p.at, p.far, x), (n * 2 + .9) / 8);
/** How many lines a page has, and how large one character is on the picture. */
export const ROWS = 4, WIDE = 8.6, HIGH = 5.1, STEP = 9.7;

export interface Rnd { (): number }
export const dice = (seed: number): Rnd => { let s = (seed * 2654435761) >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

/** One stroke on the page: points in picture pixels, evenly close, and how long it takes. */
export interface Stroke { x: Float32Array; y: Float32Array; n: number; len: number; sec: number }
const FINE = .42;
/** A character on the page at `x`, on line `row` (or on any other line: its height at x). No two of the same come out alike. */
export function put(g: Glyph, x: number, row: number | ((x: number) => number), r: Rnd, size = 1): Stroke[] {
  const height = typeof row === 'number' ? (X: number) => lineY(row, X) : row;
  const lean = (r() - .5) * .16 + .05, w = WIDE * size * (.9 + r() * .2), h = HIGH * size * (.9 + r() * .2), up = (r() - .5) * .7, skew = (r() - .5) * .1, at = (u: number, v: number): [number, number] => { const a = (u - 50) / 100, b = (v - 50) / 100, X = x - (a - b * lean) * w; return [X, height(X) + up - (b + a * skew) * h]; };
  return g.map((s) => {
    const p: [number, number][] = []; for (let i = 0; i < s.length; i += 2) p.push(at(s[i] + (r() - .5) * 7, s[i + 1] + (r() - .5) * 7));
    // a hand rounds corners: a smooth way through the points, then even steps along it
    const q: [number, number][] = []; if (p.length === 2) p.splice(1, 0, [(p[0][0] + p[1][0]) / 2 + (r() - .5) * .5, (p[0][1] + p[1][1]) / 2 + (r() - .5) * .3]);
    for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 10; k++) { const t = k / 10, f = (m: 0 | 1) => { const ta = (c[m] - a[m]) * .42, tb = (d[m] - b[m]) * .42, e = t * t, o = e * t; return (2 * o - 3 * e + 1) * b[m] + (o - 2 * e + t) * ta + (3 * e - 2 * o) * c[m] + (o - e) * tb; }; q.push([f(0), f(1)]); } } q.push(p[p.length - 1]);
    let len = 0; const l = [0]; for (let i = 1; i < q.length; i++) l.push((len += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]))); const n = Math.max(3, Math.ceil(len / FINE) + 1), X = new Float32Array(n), Y = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++) { const d = (len * i) / (n - 1); while (j < l.length - 2 && l[j + 1] < d) j++; const t = clamp((d - l[j]) / Math.max(1e-6, l[j + 1] - l[j])); X[i] = mix(q[j][0], q[j + 1][0], t); Y[i] = mix(q[j][1], q[j + 1][1], t); }
    return { x: X, y: Y, n, len, sec: clamp(.074 + len * .0118, .09, .22) * (.92 + r() * .2) };
  });
}

/** A line that was written long ago, from `from` down to `to`, words and gaps and all. The same dice give the same line. */
export function* written(line: (x: number) => number, from: number, to: number, r: Rnd, size = 1): Generator<Stroke> {
  let last = -1, word = 2 + Math.floor(r() * 4); for (let x = from; x > to + WIDE * size * .5; ) { let g = 0; do g = Math.floor(r() * GLYPHS.length); while (g === last); last = g; yield* put(GLYPHS[g], x, line, r, size); x -= STEP * size * (.94 + r() * .14); if (--word <= 0) { word = 2 + Math.floor(r() * 5); x -= STEP * size * .45; } }
}

/** What comes next for the pen. */
export type Step =
  | { do: 'stroke'; s: Stroke; sec: number }
  /** Through the air to a point, `lift` pixels high; `hand`: where the heel of the hand settles meanwhile, as the middle of what it will write. */
  | { do: 'hop'; x: number; y: number; lift: number; sec: number; hand?: [number, number] }
  | { do: 'rest'; sec: number; lift: number }
  /** To the start of the next line. */
  | { do: 'home'; x: number; y: number; lift: number; sec: number; hand: [number, number]; row: number }
  /** A pause: the pen waits over the page. */
  | { do: 'think'; sec: number };

/** The text without an end, a phrase at a time. After the last line comes the first one again: by then it is bare paper (Ink). `slow` 0 in a session … 1 when nobody works. */
export function createText(r: Rnd, start = 0, page: Page = PAGE) {
  const high = (n: number) => (X: number) => lineY(n, X, page); let row = start, x = page.from - r() * 5, since = 0, wait = 2 + Math.floor(r() * 2), begun = false; const recent: number[] = [];
  const pick = () => { let g = 0; do g = Math.floor(r() * GLYPHS.length); while (recent.includes(g)); recent.push(g); if (recent.length > 14) recent.shift(); return GLYPHS[g]; };
  return {
    next(slow: number): Step[] {
      const out: Step[] = [];
      if (x < page.to + STEP * .6) { // the line is full
        since++; row = (row + 1) % ROWS; x = page.from - r() * 6;
        if (since >= wait) { since = 0; wait = 2 + Math.floor(r() * 3); out.push({ do: 'rest', sec: .22, lift: 2.4 }, { do: 'think', sec: (1.4 + r() * 1.8) * (1 + slow * .6) }); }
        /* from the last line up to the first the arm has further to go: it takes its time */ out.push({ do: 'home', x, y: high(row)(x), lift: 7, sec: (.62 + r() * .14) * (row ? 1 : 1.35), hand: [x - STEP, high(row)(x - STEP)], row });
      }
      const room = Math.max(1, Math.round((x - page.to) / STEP)), many = Math.min(room, r() < .22 ? 4 : r() < .4 ? 2 : 3), mid = x - (many - 1) * STEP * .5; let first = true;
      for (let i = 0; i < many; i++) { // two to four characters while the heel of the hand stays where it is
        const small = r() < .1, g = put(pick(), x, high(row), r, small ? .72 : 1);
        g.forEach((s, j) => {
          const go = first ? (begun ? .26 + r() * .07 : .3) : j ? .046 + r() * .03 : .085 + r() * .045; out.push({ do: 'hop', x: s.x[0], y: s.y[0], lift: first ? 3.2 : j ? 1.1 + r() * .6 : 1.7 + r() * .6, sec: go * (1 + slow * .25), hand: first ? [mid, high(row)(mid)] : undefined }); first = false;
          out.push({ do: 'stroke', s, sec: s.sec * (1 + slow * .22) });
        });
        x -= STEP * (small ? .8 : 1) * (.94 + r() * .14);
      }
      begun = true; const long = r() < .24; out.push({ do: 'rest', sec: (long ? .38 + r() * .6 : .06 + r() * .12) * (1 + slow * 1.6), lift: long ? 3 : 1.8 }); if (long) x -= STEP * .45; return out;
    },
    /** Line `n` as it stood on the page before anybody looked. */
    past(n: number): Stroke[] { const all: Stroke[] = []; for (let q = page.from - r() * 6; q > page.to + STEP * .6; q -= STEP * (.94 + r() * .14) + (r() < .1 ? STEP * .45 : 0)) all.push(...put(pick(), q, high(n), r)); return all; },
  };
}

/** Where the pen is on its way over a stroke after `t` of it, 0…1, as a place in its points. */
export const on = (s: Stroke, t: number): number => reach(t) * (s.n - 1);

/** A written line: */
export interface Line { /** pairs of corners so far, */ n: number; /** the first of them the graphics chip has not got yet, */ fresh: number; /** and how much of its ink is left, 1 … 0. */ left: number }
/** Pairs of corners there is room for in a line. A full one takes some 750. */
export const ROOM = 1600;
/** The ink of the page, ready for the graphics chip: a ribbon for every line, each in a place of its own, which is used again when that line has gone.
 *  What is written stays written. Nobody ever sees a page empty itself: while she writes a line, the oldest one, the next she will need, pales so slowly that nobody notices (`ebb` in motion.ts). */
export class Ink {
  /** Four numbers a corner: x, y, side (−1…1), half width. */
  readonly v = new Float32Array(ROWS * ROOM * 8); readonly lines: readonly Line[] = Array.from({ length: ROWS }, () => ({ n: 0, fresh: 0, left: 1 }));
  /** The line she is at. */ row = 0; /** Where the ink ends. */ x = 0; y = 0; private open = false;
  /** The line she comes to when this one is full. */ get next(): Line { return this.lines[(this.row + 1) % ROWS]; }
  /** On to a line, and it is bare paper. */
  turn(row: number): void { this.row = row; const l = this.lines[row]; l.n = l.fresh = 0; l.left = 1; this.open = false; }
  private pair(x: number, y: number, nx: number, ny: number, w: number): void { const l = this.lines[this.row]; if (l.n >= ROOM) return; const i = (this.row * ROOM + l.n) * 8, v = this.v; v[i] = x + nx * w; v[i + 1] = y + ny * w; v[i + 2] = 1; v[i + 3] = w; v[i + 4] = x - nx * w; v[i + 5] = y - ny * w; v[i + 6] = -1; v[i + 7] = w; l.n++; }
  /** The nib touches the paper here; from the last stroke to this one there is no ink. */
  down(x: number, y: number): void { const { n } = this.lines[this.row]; if (n) { const i = (this.row * ROOM + n) * 8 - 4, v = this.v, a = v[i], b = v[i + 1]; this.pair(a, b, 0, 0, 0); } this.x = x; this.y = y; this.pair(x, y, 0, 0, 0); this.pair(x, y, 0, 1, .3); this.open = true; }
  /** And comes to here. `press` 0…1: a slow nib leaves more. */
  to(x: number, y: number, press: number): void {
    if (!this.open) { this.down(x, y); return; } const dx = x - this.x, dy = y - this.y, l = Math.hypot(dx, dy); if (l < .18) return; const w = .34 + .26 * press; /* flat paper: what runs away from us is seen shorter, and thinner across */ this.pair(x, y, -dy / l, dx / l, w * (.82 + .18 * Math.abs(dx) / l)); this.x = x; this.y = y;
  }
  /** Lifted: the stroke ends in a point. */
  up(): void { if (this.open) { this.pair(this.x, this.y, 0, 0, 0); this.open = false; } }
  /** A whole stroke at once, for what stood there before. */
  lay(s: Stroke): void { this.down(s.x[0], s.y[0]); for (let i = 1; i < s.n; i++) this.to(s.x[i], s.y[i], touch(i / (s.n - 1))); this.up(); }
}
/** How hard the nib presses along a stroke: it settles, runs, and leaves. */
export const touch = (u: number): number => .35 + .65 * (1 - (2 * u - .7) ** 2 * .55);
