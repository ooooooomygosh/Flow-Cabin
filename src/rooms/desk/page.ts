// The page before the one she writes on: the day so far, a line for every session, the first one at the top, nearest to us. She sits opposite, so
// for us it runs from right to left and hangs from its line. It is a hand to look at, not to read. A morning begins with an empty page.
// What she writes now is under her pen, and comes from it: src/stage/puppet/write.ts.
import type { FocusSpan } from '../../days/index.tsx';
import { dice, written } from '../../stage/puppet/write.ts';

type Pt = [number, number];
/** The part of the painting the writing lies on, and how fine it is drawn. */
export const PAPER = { x: 996, y: 728, w: 262, h: 86 };
const FINE = 3, { x: X, y: Y, w: W, h: H } = PAPER;
export const QUAD: [Pt, Pt, Pt, Pt] = [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H]];

/** The edge of that page near us and the one near her, from the fold to the outside, read off the painting. */
const AT = [0, .15, .3, .45, .6, .8, 1], NEAR: Pt[] = [[1004, 796.5], [1022, 791], [1050, 790], [1090, 793], [1128, 798], [1180, 804.3], [1232, 808]], FAR: Pt[] = [[1009, 752], [1024, 738], [1050, 733.2], [1088, 735], [1130, 741.4], [1190, 751.5], [1253, 757.7]];
export const LINES = 8;

const bend = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A smooth way through points given at `at`. */
function through(pts: Pt[], at: number[], u: number): Pt {
  let i = 0; while (i < at.length - 2 && u > at[i + 1]) i++; const t = Math.max(0, Math.min(1, (u - at[i]) / (at[i + 1] - at[i]))), p = (n: number) => pts[Math.max(0, Math.min(pts.length - 1, n))];
  return [bend(p(i - 1)[0], p(i)[0], p(i + 1)[0], p(i + 2)[0], t), bend(p(i - 1)[1], p(i)[1], p(i + 1)[1], p(i + 2)[1], t)];
}
/** A place on the ruled line `n` of the page before, 0 the one nearest to us. */
export function ruled(n: number, u: number): Pt { const a = through(NEAR, AT, u), b = through(FAR, AT, u), v = .19 + .082 * n; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]; }

/** How much of its line every session of the day fills: all of it when it did what it set out to do. */
export const filled = (spans: Pick<FocusSpan, 'sec' | 'planned' | 'finished'>[]): number[] => spans.filter((s) => s.sec >= 60).slice(-LINES).map((s) => (s.finished ? 1 : Math.max(.12, Math.min(1, s.sec / (s.planned || 1500)))));

/** The page before: a line for every session of the day. */
function before(g: CanvasRenderingContext2D, day: number[]): void {
  g.lineCap = g.lineJoin = 'round'; day.forEach((f, i) => { // in the same hand she writes with now, a little smaller: these lines stand closer
    const a = .92, way: Pt[] = []; for (let u = .02; u <= .98; u += .02) way.push(ruled(i, u)); const line = (x: number) => { let k = 0; while (k < way.length - 2 && way[k + 1][0] < x) k++; const [p, q] = [way[k], way[k + 1]]; return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); }, far = 1 - i * .022;
    g.lineWidth = .86 * far; for (const s of written(line, ruled(i, a)[0], ruled(i, a - .85 * f)[0], dice(i * 13 + 21), .74 * far)) { g.beginPath(); g.moveTo(s.x[0], s.y[0]); for (let k = 1; k < s.n; k++) g.lineTo(s.x[k], s.y[k]); g.stroke(); }
  });
}
/** Keeps the picture of the writing. `step` gives it back when it has changed. */
export function createWriting() {
  const c = document.createElement('canvas'); c.width = W * FINE; c.height = H * FINE; const g = c.getContext('2d')!; let stood: string | null = null;
  return {
    /** `day`: how full the lines of today are. */
    step(day: number[]): HTMLCanvasElement | null {
      const k = day.join(); if (k === stood) return null; stood = k;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(FINE, 0, 0, FINE, -X * FINE, -Y * FINE); g.strokeStyle = 'rgba(50, 40, 36, .7)'; before(g, day); return c;
    },
  };
}
