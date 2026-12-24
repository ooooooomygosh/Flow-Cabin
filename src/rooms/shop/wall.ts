// Where the sleeves stand on the three ledges. All in picture pixels; no React, no page.

export const SIZE = 118;
/** Tops of the brass ledges, and how far a sleeve may stand to the left and right. */
export const LEDGES = [218, 424, 614] as const;
const ENDS = [98, 1008] as const, PITCH = 154, TIGHT = 144, MOST = 6;
/** The lamps hang over this line. */
export const LAMP = 581;

export interface Wall { cols: number; /** From the middle of one sleeve to the next. */ pitch: number; left: number; right: number }
export interface Seat { /** Middle of the sleeve. */ x: number; ledge: 0 | 1 | 2; /** Place on its ledge, from the left. */ n: number }
type Rows = [number, number, number];
/** One hanging of the wall: where in the list it begins, and how many stand on each ledge. */
export interface Page { from: number; rows: Rows }

/** What fits between the two edges of the visible picture. */
export function wallOf(left: number, right: number): Wall {
  const a = Math.max(ENDS[0], left + 12), b = Math.max(a + SIZE, Math.min(ENDS[1], right - 12)), w = b - a - SIZE, cols = Math.max(1, Math.min(MOST, Math.floor(w / TIGHT) + 1));
  return { cols, pitch: cols > 1 ? Math.min(PITCH, w / (cols - 1)) : PITCH, left: a, right: b };
}
/** A few records gather in the light instead of filling the first ledge. */
export function share(n: number, cols: number): Rows {
  const m = Math.min(n, cols * 3); if (m === 1) return [0, 1, 0];
  const k = Math.floor(m / 3), r = m % 3; return [k + (r > 0 ? 1 : 0), k + (r > 1 ? 1 : 0), k];
}
/** All hangings of the wall. `light`: the last few gather under the lamps. `rows`: what was looked for is read like a page, the top ledge first, and every group begins on a ledge of its own. `sign`: the middle ledge is taken by a sign. */
export function hang(groups: number[], w: Wall, how: 'light' | 'rows' | 'sign' = 'light'): Page[] {
  const count = groups.reduce((a, b) => a + b, 0), out: Page[] = [], cols = w.cols; if (!count) return [{ from: 0, rows: [0, 0, 0] }];
  if (how === 'light') { for (let i = 0; i < count; i += cols * 3) out.push({ from: i, rows: share(count - i, cols) }); return out; }
  const ledges = groups.flatMap((g) => Array.from({ length: Math.ceil(g / cols) }, (_, i) => Math.min(cols, g - i * cols))), per = how === 'sign' ? 2 : 3;
  for (let i = 0, from = 0; i < ledges.length; i += per) { const [a, b = 0, c = 0] = ledges.slice(i, i + per); out.push({ from, rows: how === 'sign' ? [a, 0, b] : [a, b, c] }); from += a + b + c; }
  return out;
}
export const holds = (p: Page): number => p.rows[0] + p.rows[1] + p.rows[2];
/** Seats in reading order. Every row stands under its lamp as far as the ledge allows. */
export function seats(rows: Rows, w: Wall): Seat[] {
  return rows.flatMap((m, ledge) => {
    const half = ((m - 1) * w.pitch + SIZE) / 2, mid = Math.max(w.left + half, Math.min(w.right - half, LAMP));
    return Array.from({ length: m }, (_, i): Seat => ({ x: Math.round((mid + (i - (m - 1) / 2) * w.pitch) * 2) / 2, ledge: ledge as 0 | 1 | 2, n: i }));
  });
}

/** Where the arrow keys lead. `at` is the place in the whole list; -1 means nothing is chosen yet and the first one of the page is taken. */
export function step(key: string, at: number, page: number, pages: Page[], w: Wall): number | null {
  const end = pages.at(-1)!, last = end.from + holds(end) - 1, p = pages[page]; if (last < 0 || !/^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End)$/.test(key)) return null;
  const here = at >= p.from && at < p.from + holds(p); if (!here && key.startsWith('Arrow')) return p.from;
  const near = (q: Page | undefined, ledges: number[], x: number): number | null => { if (!q) return null; const s = seats(q.rows, w); for (const l of ledges) { let best = -1; s.forEach((o, i) => { if (o.ledge === l && (best < 0 || Math.abs(o.x - x) < Math.abs(s[best].x - x))) best = i; }); if (best >= 0) return q.from + best; } return null; };
  switch (key) {
    case 'ArrowLeft': return Math.max(0, at - 1); case 'ArrowRight': return Math.min(last, at + 1);
    case 'Home': return 0; case 'End': return last;
    case 'PageDown': return pages[page + 1]?.from ?? (here ? at : p.from); case 'PageUp': return pages[page - 1]?.from ?? 0;
  }
  const me = seats(p.rows, w)[at - p.from], down = key === 'ArrowDown', on = [0, 1, 2].filter((l) => (down ? l > me.ledge : l < me.ledge)); if (!down) on.reverse();
  return near(p, on, me.x) ?? near(pages[down ? page + 1 : page - 1], down ? [0, 1, 2] : [2, 1, 0], me.x) ?? at;
}
/** The page holding a place in the list. */
export function pageOf(i: number, pages: Page[]): number { let n = pages.length - 1; while (n > 0 && pages[n].from > i) n--; return n; }

/** How much of the lamp reaches this place on the wall, 0…1. */
export const glow = (x: number): number => Math.exp(-(((x - LAMP) / 260) ** 2));
