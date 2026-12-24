// Which part of the window the painting fills. No page: tested in node.
import type { SceneId } from '../stage/types.ts';
import type { Ends } from '../stage/stage.ts';
/** What the names at the top and the glass of the player at rest lie over (src/app/dock), and the width of the side panel in app.css, and of the settings, which open there too. */
export const TOP = 46, LOW = 64, PANEL = 372, WIDE = 560;
/** How much of the window a panel takes: the usual one, or so many pixels. */
export const sideOf = (beside: boolean | number): number => (typeof beside === 'number' ? beside : beside ? PANEL : 0);
/** So far down the rooms of a word reach, which stand under it. */
export const UNDER = 72;
/** What the open glass takes, `--high` in app.css. */
export const HIGH = 116;
const SIZE = [1672, 941] as const, OVER = 1.012;

/** A window that is taller than a painting cuts its sides. So there the painting stands a little smaller, with some air above and below it, and its first and last rows are drawn out to fill that:
 *  sky, beams and boards, a table top. How far at most, as a share of the height, and how many rows give the picture for it. Nothing written, round or movable may lie among them. */
const ENDS: Readonly<Record<SceneId, readonly [up: number, rows: number, low: number, rows: number, right?: Ends['right']]>> = {
  house: [0, 90, .08, 70], desk: [.035, 200, .05, 36], plan: [.04, 110, .045, 80], shop: [.04, 22, .05, 45], listen: [.03, 20, .06, 100],
  rest: [.04, 95, .05, 60], brew: [.04, 190, .05, 40], train: [.07, 20, .035, 20, [1235, 1345, 190]], roof: [.065, 160, .02, 22], days: [.07, 150, .115, 55],
};
/** The cat before the house sits on this row of the painting. The open glass should not cover it, so in a low window the house stands a little higher. */
const STEP = 866;
/** The board of the train hangs from this row on, and has to stay under the names, and where there is room under the rooms as well; below, as many rows as this may go for that, down to the cat's paws. */
const BOARD = 26, PAWS = 27;
/** In a narrow window the glass reaches as far as the cat on the seat: there the picture ends higher, so that all of the cat lies above the glass at rest. The skirt and the seat are cloth down to the last row. */
const NARROW = 1200, SEAT = .12;
export function endsOf(w: number, h: number, id: SceneId): Ends {
  const [a, upRows, most, lowRows, right] = ENDS[id], [W, H] = SIZE, b = id === 'house' ? Math.max(.035, Math.min(most, 1 - (1 - HIGH / h) * H / STEP)) : id === 'train' && w < NARROW ? SEAT : most, all = (a + b) * h, take = Math.max(0, Math.min(h - w * H / W * OVER, all)) / all; let up = a * h * take, low = b * h * take;
  if (id === 'train') { const k = Math.max(w / W, (h - up - low) / H) * OVER, need = Math.min(UNDER - BOARD * k, h - (w < NARROW ? LOW : 0) - (H - PAWS) * k); if (need > up) { low = Math.max(0, low + up - need); up = need; } }
  return { up, low, upRows, lowRows, right };
}
/** All of it, up to the panel: names and player stand in front of the painting, so nothing moves at a touch of the mouse. With a room: where its painting itself lies. */
export function area(w: number, h: number, beside: boolean | number = false, id?: SceneId): { x: number; y: number; w: number; h: number } { const e = id && endsOf(w, h, id); return { x: 0, y: e ? e.up : 0, w: w - sideOf(beside), h: e ? h - e.up - e.low : h }; }
