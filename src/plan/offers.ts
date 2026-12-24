// The line at the timer: which thing on today's sheet it stands for, and what can be picked instead. Plain data, tested in node.
import { dayOf } from '../days/model.ts';
import { offerNotes } from '../focus/machine.ts';
import { nextOf, ofDay, open, same, type Item } from './model.ts';

/** The thing with the words that are written there. While nothing is written, what comes next. */
export function meant(items: Item[], typed: string, now: number, last: string | null = null): Item | null {
  const t = typed.trim(); return t ? ofDay(items, dayOf(now)).find((i) => open(i) && same(i.title, t)) ?? null : nextOf(items, now, last);
}
/** What a session with these words is for: the thing it began with (`link`), unless another one was written there on the way. Ticked off meanwhile it is still the same one. */
export function during(items: Item[], link: string | null, note: string, now: number): Item | null {
  const x = items.find((i) => i.id === link) ?? null, t = note.trim(); if (x && same(x.title, t)) return x; const all = ofDay(items, dayOf(now)).filter((i) => same(i.title, t)); return all.find(open) ?? all[0] ?? x;
}
export interface Offers { todo: Item[]; past: string[] }
/** What is open today, in the order of the sheet, then earlier notes. Where not all of it has room, the last row is for what was written last: one has often come straight from the wall. What stands in the line already (`shown`) is not said twice, and what is on today's sheet, done or not, is not an earlier note. */
export function offersFor(items: Item[], recent: string[], typed: string, shown: string | null, now: number, rows = 3): Offers {
  const mine = ofDay(items, dayOf(now)), whole = mine.some((i) => i.id === shown && same(i.title, typed)), q = whole ? '' : typed.trim().toLowerCase(), known = new Set(mine.map((i) => i.title)); // words picked from the sheet are not a search
  const all = mine.filter((i) => open(i) && i.id !== shown && (!q || i.title.toLowerCase().includes(q))), last = all.reduce<Item | null>((a, i) => (a && a.id > i.id ? a : i), null), n = all.indexOf(last!), todo = n < rows ? all.slice(0, rows) : [...all.slice(0, rows - 1), last!]; return { todo, past: offerNotes(recent.filter((r) => !known.has(r)), q, rows - todo.length) };
}
