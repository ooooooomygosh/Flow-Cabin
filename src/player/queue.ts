// The play order. Pure: every function returns a new queue, so a peek can never disturb what is playing.
import type { Track } from '../shared/types.ts';
import type { Repeat } from './index.ts';

export interface Queue {
  tracks: readonly Track[];
  /** One number per entry, so the same song may sit in the queue twice. */
  keys: readonly number[];
  index: number;
  /** Original order of the keys while shuffled, otherwise null. */
  home: readonly number[] | null;
}
export const EMPTY: Queue = { tracks: [], keys: [], index: -1, home: null };
type Random = () => number;
let serial = 0;
const fresh = (n: number) => Array.from({ length: n }, () => ++serial);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function make(tracks: readonly Track[], index: number, shuffle: boolean, random: Random = Math.random): Queue {
  if (!tracks.length) return EMPTY;
  const q: Queue = { tracks: [...tracks], keys: fresh(tracks.length), index: clamp(Math.trunc(index) || 0, 0, tracks.length - 1), home: null };
  return shuffle ? shuffled(q, true, random) : q;
}
function ordered(q: Queue, keys: readonly number[], index: number, home: Queue['home']): Queue {
  const at = new Map(q.keys.map((k, i) => [k, q.tracks[i]]));
  return { tracks: keys.map((k) => at.get(k)!), keys, index, home };
}
function mix<T>(list: readonly T[], random: Random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** On: the current track stays first and everything else follows once. Off: back to the order it had. */
export function shuffled(q: Queue, on: boolean, random: Random = Math.random): Queue {
  if (on === (q.home !== null) || !q.keys.length) return q;
  const now = q.keys[q.index];
  if (!on) return ordered(q, q.home!, Math.max(0, q.home!.indexOf(now)), null);
  return ordered(q, [now, ...mix(q.keys.filter((k) => k !== now), random)], 0, q.keys);
}
/** A new shuffled round over the same tracks. What was heard in the second half of the old one stays out of the first third, so no song is back after two others. */
function again(q: Queue, random: Random): Queue {
  const n = q.keys.length, late = new Set(q.keys.slice(Math.max(0, q.index + 1 - Math.floor(n / 2)), q.index + 1)), early = mix(q.keys.filter((k) => !late.has(k)), random).slice(0, Math.ceil(n / 3)), first = new Set(early);
  return ordered(q, [...early, ...mix(q.keys.filter((k) => !first.has(k)), random)], 0, q.home);
}

/** What comes next, or null when the music should stop. `auto` is the natural end of a track, not a button. */
export function following(q: Queue, repeat: Repeat, auto: boolean, random: Random = Math.random): Queue | null {
  if (!q.tracks.length) return null;
  if (auto && repeat === 'one') return q;
  for (let i = q.index + 1; i < q.tracks.length; i++) if (q.tracks[i].playable !== false) return { ...q, index: i };
  if (repeat === 'off') return null;
  const w = q.home ? again(q, random) : { ...q, index: 0 };
  for (let i = 0; i < w.tracks.length; i++) if (w.tracks[i].playable !== false) return { ...w, index: i };
  return null;
}
/** One back, or null when there is nothing before this one. */
export function preceding(q: Queue, repeat: Repeat): Queue | null {
  for (let i = q.index - 1; i >= 0; i--) if (q.tracks[i].playable !== false) return { ...q, index: i };
  if (repeat === 'off' || q.home) return null;
  for (let i = q.tracks.length - 1; i > q.index; i--) if (q.tracks[i].playable !== false) return { ...q, index: i };
  return null;
}

export function insert(q: Queue, tracks: readonly Track[], where: 'next' | 'end'): Queue {
  if (!tracks.length) return q;
  if (!q.tracks.length) return make(tracks, 0, false);
  const keys = fresh(tracks.length), at = where === 'next' ? q.index + 1 : q.tracks.length;
  const put = <T>(a: readonly T[], b: readonly T[], i: number) => [...a.slice(0, i), ...b, ...a.slice(i)];
  const home = q.home && put(q.home, keys, where === 'next' ? q.home.indexOf(q.keys[q.index]) + 1 : q.home.length);
  return { tracks: put(q.tracks, tracks, at), keys: put(q.keys, keys, at), index: q.index, home };
}
/** Removing the current entry leaves the index on whatever moved into its place. */
export function without(q: Queue, i: number): Queue {
  if (!(i in q.tracks)) return q;
  if (q.tracks.length === 1) return EMPTY;
  const key = q.keys[i], tracks = q.tracks.filter((_, j) => j !== i), keys = q.keys.filter((_, j) => j !== i);
  return { tracks, keys, index: Math.min(i < q.index ? q.index - 1 : q.index, tracks.length - 1), home: q.home && q.home.filter((k) => k !== key) };
}
export function moved(q: Queue, from: number, to: number): Queue {
  if (!(from in q.tracks)) return q;
  const at = clamp(to, 0, q.tracks.length - 1); if (at === from) return q;
  const shift = <T>(a: readonly T[]) => { const b = [...a], [x] = b.splice(from, 1); b.splice(at, 0, x); return b; };
  const keys = shift(q.keys);
  return { tracks: shift(q.tracks), keys, index: keys.indexOf(q.keys[q.index]), home: q.home };
}
export function cutAfter(q: Queue): Queue {
  if (q.index >= q.tracks.length - 1) return q;
  const keys = q.keys.slice(0, q.index + 1), stay = new Set(keys);
  return { tracks: q.tracks.slice(0, q.index + 1), keys, index: q.index, home: q.home && q.home.filter((k) => stay.has(k)) };
}

export const CAP = 500;
/** The saved form: at most CAP entries around the current one, with the original order as positions. */
export function pack(q: Queue): { tracks: readonly Track[]; index: number; home?: number[] } {
  const from = clamp(q.index - 100, 0, Math.max(0, q.tracks.length - CAP)), keys = q.keys.slice(from, from + CAP), spot = new Map(keys.map((k, i) => [k, i]));
  return { tracks: q.tracks.slice(from, from + CAP), index: q.index - from, home: q.home ? q.home.filter((k) => spot.has(k)).map((k) => spot.get(k)!) : undefined };
}
export function unpack(tracks: readonly Track[], index: number, home: unknown): Queue {
  const q = make(tracks, index, false);
  if (!Array.isArray(home) || home.length !== q.keys.length || new Set(home).size !== home.length || !home.every((i) => i in q.keys)) return q;
  return { ...q, home: home.map((i: number) => q.keys[i]) };
}
