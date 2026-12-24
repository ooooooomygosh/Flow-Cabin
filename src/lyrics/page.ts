// How much of the wall the words may use, and which of them stand on it whole. Pure.

/** Heights are in px from the head of the page. Rows that end left of `turn` may go down to `low`, the top of the sleeve; wider ones end at `wide`, above the lamp. */
export interface Area { wide: number; low: number; turn: number }
export const footOf = (a: Area, right: number): number => (right <= a.turn ? a.low : a.wide);

/** A row is seen whole or not at all. `air` is the empty edge around its letters. */
export const whole = (y: number, h: number, air: number, foot: number): boolean => y + air >= -1 && y + h - air <= foot + 1;

/** The rows after the sung one: the last whole one is the faintest. */
const FADE = [.38, .6, .72, .8];
export const ahead = (d: number, seen: number): number => (seen < 2 ? .5 : FADE[Math.min(FADE.length - 1, Math.max(0, seen - d))]);

/** Where a row is held, measured from its own top: its first line of letters hangs on the anchor, but the row lifts as far as it must to leave room for the whole next one. */
export function held(o: { h: number; first: number; next: number; base: number; foot: number }): number { return Math.max(o.first, Math.min(o.base, o.h + o.next - (o.foot - o.base))); }

/** Words without times are laid in columns, never beginning one with the gap between two verses. `rows` are heights, `gap[i]` says that a row is empty. */
export function columns(rows: readonly number[], gap: readonly boolean[], max: number): [from: number, to: number][] {
  const out: [number, number][] = []; let from = 0, h = 0;
  for (let i = 0; i < rows.length; i++) {
    if (i === from && gap[i]) { from = i + 1; continue; }
    if (h + rows[i] > max + .5 && i > from) { if (gap[i]) { out.push([from, i]); from = i + 1; h = 0; continue; } out.push([from, i]); from = i; h = 0; }
    h += rows[i];
  }
  if (from < rows.length) out.push([from, rows.length]); return out;
}
/** The first column to show when this share of the song has passed. */
export const columnAt = (share: number, cols: number, shown: number): number => Math.max(0, Math.min(cols - shown, Math.floor(Math.max(0, Math.min(.999, share || 0)) * cols)));
