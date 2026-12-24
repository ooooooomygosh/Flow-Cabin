// The sheet on the wall as plain data. Every function takes a list and returns a new one: no clock, no page, tested in node.
import { DAY_START, addDays, dayOf } from '../days/model.ts';

export interface Item {
  id: string; title: string;
  /** YYYY-MM-DD. A day begins at four in the morning, as everywhere in the cabin. */
  day: string;
  /** HH:MM. 00:00 to 03:59 is the end of that day's night. */
  time?: string;
  /** Rounds of focus it should take, 1…8. */
  want?: number;
  /** Rounds done. */
  did: number;
  /** Epoch ms. */
  doneAt?: number;
}
export type Fresh = Pick<Item, 'title' | 'day'> & Partial<Pick<Item, 'time' | 'want'>>;
export interface Plan {
  /** In the order they stand on their day. */
  items: Item[];
  /** Whatever was left before this day has been dealt with. */
  settled: string;
  /** The item the running session belongs to. */
  link: string | null;
}
export const MOST_ROUNDS = 8;
export const EMPTY: Plan = { items: [], settled: '', link: null };

const key = /^\d{4}-\d\d-\d\d$/, hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Minutes since four in the morning. */
const late = (time: string) => { const [h, m] = time.split(':').map(Number); return ((h - DAY_START + 24) % 24) * 60 + m; };
export function momentOf(day: string, time: string): number { const [y, mo, d] = day.split('-').map(Number), [h, m] = time.split(':').map(Number); return new Date(y, mo - 1, d + (h < DAY_START ? 1 : 0), h, m).getTime(); }

export const ofDay = (items: Item[], day: string): Item[] => items.filter((i) => i.day === day);
export const open = (i: Item) => i.doneAt == null;
/** Monday to Sunday. */
export function weekOf(day: string): string[] { const first = addDays(day, -((new Date(`${day}T12:00`).getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(first, i)); }

/** Stands before the first one of its day that is still to do and comes later; without a time at the end. */
function place(items: Item[], x: Item): Item[] {
  const rest = items.filter((i) => i.id !== x.id), at = x.time ? rest.findIndex((i) => i.day === x.day && open(i) && i.time != null && late(i.time) > late(x.time!)) : -1;
  return at < 0 ? [...rest, x] : [...rest.slice(0, at), x, ...rest.slice(at)];
}
const clean = (x: Item): Item => { const o: Item = { id: x.id, title: x.title.trim().slice(0, 200), day: x.day, did: x.did }; if (x.time) o.time = x.time; if (x.want) o.want = Math.max(1, Math.min(MOST_ROUNDS, Math.round(x.want))); if (x.doneAt != null) o.doneAt = x.doneAt; return o; };

export function add(items: Item[], id: string, f: Fresh): Item[] { return f.title.trim() ? place(items, clean({ ...f, id, did: 0 })) : items; }
/** Changes an item where it stands. A new day or hour finds its new place. */
export function change(items: Item[], id: string, p: Partial<Omit<Item, 'id'>>): Item[] {
  const was = items.find((i) => i.id === id); if (!was) return items; const next = clean({ ...was, ...p }); if (!next.title) return items;
  if (next.day !== was.day || (next.time && next.time !== was.time)) return place(items, next); return items.map((i) => (i === was ? next : i));
}
export const remove = (items: Item[], id: string): Item[] => items.filter((i) => i.id !== id);
/** Puts it before another one of the same day, or at the end. */
export function order(items: Item[], id: string, before: string | null): Item[] {
  const x = items.find((i) => i.id === id); if (!x || before === id) return items; const rest = remove(items, id), at = before == null ? -1 : rest.findIndex((i) => i.id === before);
  if (at >= 0) return [...rest.slice(0, at), x, ...rest.slice(at)]; let end = rest.length; while (end > 0 && rest[end - 1].day !== x.day) end--; return end ? [...rest.slice(0, end), x, ...rest.slice(end)] : [...rest, x];
}
/** One step up or down among those of its day. */
export function nudge(items: Item[], id: string, d: 1 | -1): Item[] { const x = items.find((i) => i.id === id); if (!x) return items; const day = ofDay(items, x.day), i = day.indexOf(x), to = i + d; if (to < 0 || to >= day.length) return items; return order(items, id, d < 0 ? day[to].id : day[to + 1]?.id ?? null); }
/** Undo: these items as they were, at the places they had. What happened to others since then stays. */
export function restore(items: Item[], was: Item[], ids: string[]): Item[] {
  let out = items.filter((i) => !ids.includes(i.id)); was.forEach((x, n) => { if (!ids.includes(x.id)) return; const after = was.slice(0, n).reverse().find((i) => out.some((o) => o.id === i.id)), at = after ? out.findIndex((o) => o.id === after.id) + 1 : 0; out = [...out.slice(0, at), x, ...out.slice(at)]; }); return out;
}

const WEEK = 7;
/** What is still open from the days before, as long as nobody has been asked about it. */
export function leftovers(items: Item[], settled: string, today: string): Item[] { const from = [settled, addDays(today, -WEEK)].sort()[1]; return items.filter((i) => open(i) && i.day < today && i.day >= from); }
/** Brings them to today, in their old order. An hour of yesterday means nothing today. */
export function carry(items: Item[], left: Item[], today: string): Item[] { const ids = new Set(left.map((i) => i.id)); return [...items.filter((i) => !ids.has(i.id)), ...items.filter((i) => ids.has(i.id)).map(({ time: _, ...i }) => ({ ...i, day: today }))]; }

const plain = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase();
/** The same words, however they were typed. */
export const same = (a: string, b: string): boolean => plain(a) === plain(b);
/** What to do next today: what one was at last and has not finished, then the first on the sheet without an hour. A thing with an hour is an appointment, and nobody sits down to that by himself: it comes only when there is nothing else, and not once its hour is over. */
export function nextOf(items: Item[], now: number, last: string | null = null): Item | null {
  const today = dayOf(now), todo = ofDay(items, today).filter(open), at = (i: Item) => momentOf(today, i.time!);
  return todo.find((i) => i.id === last) ?? todo.find((i) => i.time == null) ?? todo.filter((i) => at(i) > now - 10 * 60_000).sort((a, b) => at(a) - at(b))[0] ?? null;
}
/** The moments between two instants at which something should be said, and the first one after them. */
export function dueBetween(items: Item[], after: number, until: number): { due: Item[]; next: number | null } {
  const due: Item[] = []; let next: number | null = null; for (const i of items) { if (!i.time || !open(i)) continue; const t = momentOf(i.day, i.time); if (t <= after) continue; if (t <= until) due.push(i); else if (next == null || t < next) next = t; } return { due, next };
}
/** A session counts as a round when at least four fifths of it were done. Without an end it takes a quarter of an hour. Seconds. */
export const isRound = (seconds: number, planned: number | null): boolean => (planned == null ? seconds >= 15 * 60 : planned > 0 && seconds >= planned * .8);

/** Reads whatever was saved and keeps every item that makes sense. */
export function revive(doc: unknown, now = Date.now()): Plan {
  const o = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>, seen = new Set<string>(), items: Item[] = [], old = addDays(dayOf(now), -400);
  for (const v of Array.isArray(o.items) ? o.items : []) {
    const x = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>; if (typeof x.id !== 'string' || !x.id || seen.has(x.id) || typeof x.title !== 'string' || !x.title.trim() || typeof x.day !== 'string' || !key.test(x.day) || addDays(x.day, 0) !== x.day) continue;
    const n = (k: string) => (typeof x[k] === 'number' && Number.isFinite(x[k]) ? (x[k] as number) : undefined), want = n('want'), doneAt = n('doneAt'); if (x.day < old) continue; // more than a year ago: the album has the days themselves
    seen.add(x.id); items.push(clean({ id: x.id, title: x.title, day: x.day, did: Math.max(0, Math.round(n('did') ?? 0)), time: typeof x.time === 'string' && hhmm.test(x.time) ? x.time : undefined, want: want && want > 0 ? want : undefined, doneAt }));
  }
  return { items, settled: typeof o.settled === 'string' && key.test(o.settled) ? o.settled : '', link: typeof o.link === 'string' && seen.has(o.link) ? o.link : null };
}
