// Where the rooms lie to each other, read from their outlines in the painting.
import type { Quad, SceneId } from '../../stage/types.ts';

export type Way = 'left' | 'right' | 'up' | 'down';
export type Outlines = Partial<Record<string, Quad>>;
export const WAYS: Record<string, Way> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

const span = (q: Quad, i: 0 | 1): [number, number] => { const v = q.map((p) => p[i]); return [Math.min(...v), Math.max(...v)]; };
export const middle = (q: Quad): [number, number] => { const [a, b] = span(q, 0), [c, d] = span(q, 1); return [(a + b) / 2, (c + d) / 2]; };
/** Where the name of a room hangs: on the beam below it, and for the ground floor on the one above, because the slip and the player lie at its feet. */
export const plate = (q: Quad): [number, number] => { const [a, b] = span(q, 1); return [middle(q)[0], a > 600 ? a - 10 : b + 9]; };

/** The room one comes to from here in that direction. What lies straight ahead wins over what is only near. The outermost room stays. */
export function neighbour(rooms: readonly SceneId[], outlines: Outlines, from: SceneId, way: Way): SceneId {
  const here = outlines[from]; if (!here) return from;
  const [x, y] = middle(here), flat = way === 'left' || way === 'right', sign = way === 'left' || way === 'up' ? -1 : 1; let best = from, least = Infinity;
  for (const id of rooms) {
    const q = outlines[id]; if (!q || id === from) continue;
    const [a, b] = middle(q), along = (flat ? a - x : b - y) * sign, across = Math.abs(flat ? b - y : a - x), far = along + across * 2; // the next one in this row, or on the next floor
    if (along > 60 && across < along * 1.2 && far < least) { least = far; best = id; } // what lies more to the side is not on the way
  }
  return best;
}
