// Lists whose rows have different heights: the songs that come next. Pure.
import { recordId } from '../shared/loose.ts';
import type { Track } from '../shared/types.ts';

/** A song of the same record as the one above it needs neither sleeve nor name again: its row is lower and carries its place in the row of songs. */
export const TALL = 52, FLAT = 36;
export const follows = (t: Track, above: Track | undefined): boolean => !!above && (recordId(t) ? t.albumId === above.albumId : !!t.album && t.album === above.album && !above.albumId);
export const heights = (list: readonly Track[], above?: Track): number[] => list.map((t, i) => (follows(t, i ? list[i - 1] : above) ? FLAT : TALL));
/** Where each row begins; the last number is the height of all. */
export function topsOf(h: readonly number[]): number[] { const out = [0]; for (const x of h) out.push(out[out.length - 1] + x); return out; }

/** Top of the row that is lifted out at `from`, once it lies at `to` and the others have closed up. */
export const topAt = (tops: readonly number[], from: number, to: number): number => (to <= from ? tops[to] : tops[to + 1] - (tops[from + 1] - tops[from]));
/** The place nearest to where the lifted row is held. */
export function placeAt(tops: readonly number[], from: number, y: number, first = 0): number {
  let best = from, d = Infinity; for (let n = first; n < tops.length - 1; n++) { const e = Math.abs(topAt(tops, from, n) - y); if (e < d - .01) { d = e; best = n; } } return best;
}

/** A sheet of `n` equal rows in `room` pixels. The rows move a little closer when that shows all of them; otherwise the sheet ends in half a row, so that one sees it goes on. */
export function sheet(n: number, room: number, usual: number, least: number): { row: number; high: number } {
  const row = Math.min(usual, Math.floor(room / Math.max(1, n))); if (row >= least) return { row, high: n * row };
  return { row: usual, high: (Math.max(3, Math.floor(room / usual - .5)) + .5) * usual };
}
/** Is there more below? For the soft edge at the foot of such a sheet. */
export const goesOn = (el: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean => el.scrollTop + el.clientHeight < el.scrollHeight - 6;
