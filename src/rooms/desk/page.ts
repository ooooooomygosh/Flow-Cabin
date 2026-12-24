// The writing in her book. She sits opposite, so for us it runs from right to left and hangs from its line. It is a hand to look at, not to read.
// The page under her pen has the line she is at: it is long when a session has gone on for long. On the page before it stands the day so far,
// a line for every session, the first one at the top, nearest to us. A morning begins with an empty page.
import type { FocusSpan } from '../../days/index.tsx';

type Pt = [number, number];
/** The part of the painting the writing lies on, and how fine it is drawn. */
export const PAPER = { x: 996, y: 728, w: 262, h: 86 }, UNDER = { x: 900, y: 768, w: 88, h: 28 };
const FINE = 3, X = UNDER.x, Y = PAPER.y, W = PAPER.x + PAPER.w - X, H = PAPER.h;
export const QUAD: [Pt, Pt, Pt, Pt] = [[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H]];

/** The edge of that page near us and the one near her, from the fold to the outside, read off the painting. */
const AT = [0, .15, .3, .45, .6, .8, 1], NEAR: Pt[] = [[1004, 796.5], [1022, 791], [1050, 790], [1090, 793], [1128, 798], [1180, 804.3], [1232, 808]], FAR: Pt[] = [[1009, 752], [1024, 738], [1050, 733.2], [1088, 735], [1130, 741.4], [1190, 751.5], [1253, 757.7]];
/** The line under the pen: out to where the page bends into the fold. */
const LINE: Pt[] = [[900, 776], [926, 776.6], [945, 778], [960, 781.5], [972, 786], [984, 792]];
const NIB = 926, REACH = 24, BEGAN = 942, FOLD = 981;
export const LINES = 8;

const bend = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** A smooth way through points given at `at`. */
function through(pts: Pt[], at: number[], u: number): Pt {
  let i = 0; while (i < at.length - 2 && u > at[i + 1]) i++; const t = Math.max(0, Math.min(1, (u - at[i]) / (at[i + 1] - at[i]))), p = (n: number) => pts[Math.max(0, Math.min(pts.length - 1, n))];
  return [bend(p(i - 1)[0], p(i)[0], p(i + 1)[0], p(i + 2)[0], t), bend(p(i - 1)[1], p(i)[1], p(i + 1)[1], p(i + 2)[1], t)];
}
/** A place on the ruled line `n` of the page before, 0 the one nearest to us. */
export function ruled(n: number, u: number): Pt { const a = through(NEAR, AT, u), b = through(FAR, AT, u), v = .19 + .082 * n; return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]; }
const under = (x: number): Pt => [x, through(LINE, LINE.map((p) => p[0]), x)[1]];

/** How much of its line every session of the day fills: all of it when it did what it set out to do. */
export const filled = (spans: Pick<FocusSpan, 'sec' | 'planned' | 'finished'>[]): number[] => spans.filter((s) => s.sec >= 60).slice(-LINES).map((s) => (s.finished ? 1 : Math.max(.12, Math.min(1, s.sec / (s.planned || 1500)))));

const rnd = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 7; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
/** Joined writing along a way of `len` pixels: words, and in them low letters of uneven width, now and then one that reaches out, and flat ends. Always the same for the same number. */
function write(g: CanvasRenderingContext2D, way: (s: number) => Pt, from: number, len: number, seed: number, size: number): void {
  const r = rnd(seed * 13 + 5); let s = 0; g.lineCap = g.lineJoin = 'round';
  while (s < len) {
    const word = Math.min(9 + r() * r() * 34, len - s), drift = (r() - .5) * .5, pts: Pt[] = []; let up = r() < .5, d = 0; if (word < 5) break;
    const dot = (x: number, y: number) => { const [a, b] = way(from + s + Math.min(word, x)); pts.push([a, b + size * (1.1 + drift + y)]); };
    while (d < word - 2.4) { const k = r(), high = k < .12 ? 1.45 : k < .3 ? .78 : .26 + r() * .34; dot(d, up ? -high : high * .8); d += k < .12 ? .9 : .8 + r() * r() * 2.6; up = !up; } dot(word - 1.4, .1); dot(word, (r() - .5) * .3);
    g.beginPath(); g.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(...pts.at(-1)!); g.stroke();
    s += word + 3.4 + r() * 3;
  }
}

/** Keeps the picture of the writing. `step` gives it back when it has changed. */
export function createWriting() {
  const c = document.createElement('canvas'), past = document.createElement('canvas'); c.width = past.width = W * FINE; c.height = past.height = H * FINE; const g = c.getContext('2d')!, p = past.getContext('2d')!; let key = '', stood = '', lines = 0, left = 0, n = 0;
  const lay = (k: CanvasRenderingContext2D) => { k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, c.width, c.height); k.setTransform(FINE, 0, 0, FINE, -X * FINE, -Y * FINE); k.strokeStyle = 'rgba(50, 40, 36, .7)'; };
  return {
    /** `day`: how full the lines of today are. `gone`: how far the running session is, 0…1, or null. */
    step(pen: { line: number; lines: number }, day: number[], gone: number | null, now: number): HTMLCanvasElement | null {
      if (pen.lines !== lines) { lines = pen.lines; left = now; n++; } const old = Math.max(0, 1 - (now - left) / 700), nib = NIB + (.5 - (old > 0 && pen.line > .5 ? 0 : pen.line)) * REACH, out = BEGAN + (FOLD - BEGAN) * (gone ?? 0), k = `${Math.round(nib * 2)} ${Math.round(out)} ${old.toFixed(1)} ${day.join()}`; if (k === key) return null; key = k;
      if (day.join() !== stood) { stood = day.join(); lay(p); day.forEach((f, i) => { const a = .92, b = a - .85 * f; p.lineWidth = 1.25 - i * .04; write(p, (s) => ruled(i, a - s / 236), 0, (a - b) * 236, i + 21, 1.9 - i * .07); }); }
      lay(g); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(past, 0, 0); g.restore(); g.lineWidth = 1.35;
      const at = (s: number) => under(out - s); write(g, at, 0, out - Math.max(nib + 1, BEGAN), 3, 2); if (nib + 1 < BEGAN) write(g, (s) => under(BEGAN - s), 0, BEGAN - nib - 1, 60 + n, 2);
      if (old > 0 && left) { g.globalAlpha = old; write(g, (s) => under(BEGAN - s), 0, REACH, 59 + n, 2); g.globalAlpha = 1; } return c; // the end of the last line goes as her hand comes back
    },
  };
}
