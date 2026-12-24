// The time lyrics live by, and the line that belongs to it.
import { useSyncExternalStore } from 'react';
import { player, position } from '../player/index.ts';
import { lyrics } from './state.ts';
import { lineAt } from './timeline.ts';
import type { LyricLine, Lyrics } from './types.ts';

/** Development only: a clock that runs without music. */
let fake: { at: number; from: number; run: boolean } | null = null;
const wakers = new Set<() => void>();
export function fakeClock(at: number | null, run = false): void { fake = at == null ? null : { at, from: performance.now(), run }; for (const f of wakers) f(); }

/** Somebody is turning the record by hand: the words show that place of the song while the music plays on where it is. null when let go. */
let held: number | null = null;
export function holdLyrics(at: number | null): void { if (at === held) return; held = at; for (const f of wakers) f(); }
export const isHeld = () => held != null;

/** A window of its own has no player in it: there somebody else knows how far the song is, and takes it to another place. */
export interface Source { time(): number; running(): boolean; /** Calls back when any of that changes. */ on(fn: () => void): () => void; go(at: number): void }
let source: Source | null = null;
export const hearFrom = (s: Source): void => { source = s; };
export const goTo = (at: number): boolean => { source?.go(at); return !!source; };

export const isFake = () => fake != null;
const songTime = () => (held != null ? held : fake ? fake.at + (fake.run ? (performance.now() - fake.from) / 1000 : 0) : source ? source.time() : position());
/** Song position plus this song's offset. Safe to call every frame. */
export const lyricTime = () => songTime() + lyrics.get().offset;
export const running = () => (held != null ? false : fake ? fake.run : source ? source.running() : player.get().playing && !player.get().loading);
/** Called when the music starts, stops, or reports a new time. */
export function onClock(fn: () => void): () => void { wakers.add(fn); const off = source ? source.on(fn) : player.subscribe((s, p) => { if (s.time !== p.time || s.playing !== p.playing || s.loading !== p.loading) fn(); }); return () => { wakers.delete(fn); off(); }; }

export interface Active { index: number; line: LyricLine | null; next: LyricLine | null }
const NONE: Active = { index: -1, line: null, next: null };
let now: Active = NONE, of: Lyrics | null = null, timer: ReturnType<typeof setTimeout> | undefined, stop: (() => void) | undefined;
const subs = new Set<() => void>();

/** Look at the clock, tell the listeners when the line is another one, then sleep until the next boundary. */
function check(): void {
  clearTimeout(timer); timer = undefined;
  const { data, status } = lyrics.get(), lines = status === 'ok' && data && data.kind !== 'plain' ? data.lines : null, t = lyricTime();
  const r = lines ? lineAt(lines, t) : { index: -1, until: Infinity };
  if (r.index !== now.index || data !== of) {
    const nextAt = !lines ? -1 : r.index >= 0 ? r.index + 1 : lines.findIndex((l) => l.start > t);
    of = data; now = lines ? { index: r.index, line: lines[r.index] ?? null, next: lines[nextAt] ?? null } : NONE;
    for (const f of [...subs]) f();
  }
  if (subs.size && running() && r.until < Infinity) timer = setTimeout(check, Math.max(8, Math.min(60000, (r.until - t) * 1000 + 4)));
}
export function watchLine(fn: () => void): () => void {
  subs.add(fn);
  if (subs.size === 1) { const a = onClock(check), b = lyrics.subscribe((s, p) => { if (s.data !== p.data || s.status !== p.status || s.offset !== p.offset) check(); }); stop = () => { a(); b(); clearTimeout(timer); timer = undefined; }; check(); }
  return () => { subs.delete(fn); if (!subs.size) { stop?.(); stop = undefined; now = NONE; of = null; } };
}
const snapshot = () => now;
export const useActive = (): Active => useSyncExternalStore(watchLine, snapshot, snapshot);
