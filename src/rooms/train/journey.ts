// Where the train is. Everything follows from the line, the planned length and the seconds travelled, and those leave out the pauses,
// so the train stands still while the listener has stopped.
import type { Line } from './lines.ts';

export interface Journey { line: Line; /** Station one is going to, 0 for a ride without an end. */ to: number; /** Seconds, null without an end. */ length: number | null }
export interface Stop { /** Place on the line, 0 is the cabin. */ i: number; name: string; /** Seconds from the start. */ at: number }

/** A stretch of any length becomes a journey: to the station that lies about that far, on time to the second. */
export function journey(line: Line, seconds: number | null): Journey {
  if (seconds == null || !(seconds > 0)) return { line, to: 0, length: null };
  const m = seconds / 60; let to = 1; for (let i = 2; i < line.at.length; i++) if (Math.abs(line.at[i] - m) < Math.abs(line.at[to] - m)) to = i;
  return { line, to, length: seconds };
}
/** At the end of the line the train turns round and comes back. */
const fold = (n: number, last: number) => { const r = n % (2 * last); return r <= last ? r : 2 * last - r; };
/** The n-th stop of a journey, 0 is the start. Past the destination the train keeps to the printed minutes. */
export function stopAt({ line, to, length }: Journey, n: number): Stop {
  const last = line.stops.length - 1, i = fold(n, last); if (n <= to) return { i, name: line.stops[i], at: to ? line.at[n] / line.at[to] * length! : 0 };
  let min = 0; for (let k = to; k < n; k++) min += Math.abs(line.at[fold(k + 1, last)] - line.at[fold(k, last)]);
  return { i, name: line.stops[i], at: (length ?? 0) + min * 60 };
}
export interface Where { /** Last stop reached and the one after it, as n of stopAt. */ n: number; from: Stop; next: Stop; /** Way between the two, 0…1. */ k: number; /** Standing at the destination. */ there: boolean; /** Seconds to `next`. */ left: number }
/** `on`: the listener has chosen to stay past the destination. */
export function whereAt(j: Journey, sec: number, on = false): Where {
  if (j.length != null && sec >= j.length && !on) { const end = stopAt(j, j.to); return { n: j.to, from: end, next: end, k: 1, there: true, left: 0 }; }
  let n = 0, next = stopAt(j, 1), from = stopAt(j, 0); while (next.at <= sec + .5) { n++; from = next; next = stopAt(j, n + 1); }
  return { n, from, next, k: Math.max(0, Math.min(1, (sec - from.at) / (next.at - from.at))), there: false, left: Math.max(0, next.at - sec) };
}
/** Whole minutes to the next station, never nought while one is still on the way. */
export const minutesTo = (w: Where): number => (w.there ? 0 : Math.max(1, Math.ceil(w.left / 60)));

const unit = (x: number) => Math.max(0, Math.min(1, x));
/** The brakes are on for this long, and off again a little before the minute: what still rolls comes to rest just as the time is up. Seconds. */
const BRAKE = 14, EARLY = 7;
/** How fast the land runs past, 0…1: it gathers way, slows for every station it passes and comes to a stand at the last one. */
export function speedAt(j: Journey, sec: number, on = false): number {
  const w = whereAt(j, sec, on); if (w.there) return 0; let v = .12 + .88 * unit(sec / 14);
  const near = Math.min(w.n > 0 ? sec - w.from.at : Infinity, w.left); v = Math.min(v, .42 + .58 * unit((near - 3) / 12));
  return j.length != null && sec < j.length ? Math.min(v, unit((j.length - sec - EARLY) / BRAKE)) : v;
}
/** The train is just going through this station. */
export const passing = (w: Where, sec: number): string | null => (w.there ? null : w.n > 0 && sec - w.from.at < 9 ? w.from.name : null);

/** Which station names there is room for when they stand `gap` pixels apart: the ends and the one that matters now always, the others as they fit. */
export function named(count: number, gap: number, now: number, width: (i: number) => number): boolean[] {
  const show = Array<boolean>(count).fill(false), fits = (i: number) => show.every((s, k) => !s || Math.abs(k - i) * gap >= (width(k) + width(i)) / 2 + 7);
  for (const i of [now, count - 1, 0, ...Array.from({ length: count }, (_, k) => k)]) if (i >= 0 && i < count && !show[i] && fits(i)) show[i] = true; return show;
}

/** What a passenger loses or keeps by getting off now: the last station reached and the whole minutes travelled. null before the first one. */
export const keepsFor = (w: Where, sec: number): { to: string; min: number } | null => (w.n ? { to: w.from.name, min: Math.max(1, Math.round(sec / 60)) } : null);

/** How much of the picture is cut away above when `cut` rows have to go: the foot gives first, as far as the cat's paws allow, then the head. Picture pixels. */
export const PAWS = 27;
export const cutAbove = (cut: number): number => Math.max(0, cut - PAWS);
/** Where to look, 0…1 of the picture's height: that row at the lower edge of the strip. `r` is the picture's area, `top` and `low` are the edges of what the names
 *  and the player leave free of it, `k` is window pixels for one of the `rows`. */
export const lookAt = (r: { y: number; h: number }, top: number, low: number, rows: number, k: number): number => (r.y + r.h / 2 - top + cutAbove(rows - (low - top) / k) * k) / (rows * k);
