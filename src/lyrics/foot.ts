// Where the line of the song stands in each room: a dark, calm piece of the painting, away from her face, the cat and the things one uses. Pure.
/** [left, top, right, bottom] in picture pixels. The words stand on the bottom edge, in the middle. */
type Box = readonly [number, number, number, number];
const PLACES: Record<string, Box> = {
  desk: [596, 800, 1276, 922], // the table between the clock and the cat
  brew: [470, 806, 1420, 918], // the edge of the table
  rest: [640, 800, 1176, 926], // the blanket, below the cat
  train: [186, 742, 652, 922], // the panelling under the little table
  roof: [816, 790, 1196, 926], // the blanket
  house: [908, 800, 1432, 934], // the low wall right of the steps, beside the glass
};
const FOOT: Box = [236, 800, 1436, 912], EDGE = 24, SMALL = 250;
export interface Foot { x: number; /** Foot of the last row. */ y: number; w: number; size: number }
/** In window pixels, kept inside the window whatever part of the painting it shows. */
export function footOf(room: string | null, v: { k: number; ox: number; oy: number }, win: { w: number; h: number }): Foot {
  const at = (b: Box) => { const x = Math.max(EDGE, v.ox + b[0] * v.k); return { x, w: Math.min(win.w - EDGE, v.ox + b[2] * v.k) - x, y: Math.min(win.h - EDGE, v.oy + b[3] * v.k) }; };
  const own = at(PLACES[room ?? ''] ?? FOOT), p = own.w >= SMALL ? own : { ...at(FOOT), x: EDGE, w: win.w - 2 * EDGE }; return { ...p, size: Math.max(18, Math.min(40, 27 * v.k)) };
}
