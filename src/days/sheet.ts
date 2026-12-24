// Where the sheet of the days lies on the attic, and how its calendar divides it. Window pixels. Pure: tested in node.
import type { Rect, Sight } from '../album/place.ts';
import { byAlbum, sums, type Day } from './model.ts';

/** Where her hair begins on the painting: she and the cat stay free. */
const HER = 984;
/** With less than this beside her, next to an open panel, the sheet takes the whole width. */
const LEAST = 500;
export function sheetAt(s: Sight): Rect {
  const left = 20, beside = Math.floor(s.ox + HER * s.k) - left, all = beside < LEAST ? s.w - 2 * left : beside, w = Math.min(all, 1120), high = s.h - 18, h = Math.min(high, Math.max(480, Math.round(w * 1.02)));
  return { x: Math.round(left + (all - w) / 2), y: Math.round(s.y + 10 + (high - h) / 2), w, h };
}
/** A page of a calendar: seven columns, and as many rows as the month has weeks. `disc`: the record that lies in a day, with the number over its upper left. */
export function monthGrid(w: number, h: number, weeks: number): { cell: [w: number, h: number]; disc: number } {
  const cw = Math.floor(w / 7), ch = Math.floor(Math.max(44, Math.min(h / Math.max(5, weeks), cw * 1.06))); return { cell: [cw, ch], disc: Math.floor(Math.max(24, Math.min(cw - 14, ch - 24))) };
}
/** Twelve small months, four beside each other. */
export function yearGrid(w: number, h: number): { gap: number; cell: number; disc: number } {
  const gap = w > 640 ? 28 : 20, cell = Math.floor(Math.max(13, Math.min((w - 3 * gap) / 4 / 7, (h / 3 - 34) / 6))); return { gap, cell, disc: Math.max(11, cell - (cell > 18 ? 4 : 2)) };
}
/** A day in the small months: a dab in the colour of what was heard most, gold when one only worked, the larger the more there was. 0…1 of its place. */
export function dabOf(d: Day): { colour: string; size: number } | null {
  const { heard, focus } = sums(d); if (heard + focus < 60) return null; return { colour: byAlbum(d.plays)[0]?.tint ?? '#c4934a', size: Math.round((.5 + .5 * Math.min(1, Math.sqrt((heard + focus) / 18_000))) * 100) / 100 };
}
