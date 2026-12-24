// Keeps the record of each day: listens on the bus, writes one document per month.
import { createStore, type Store } from '../lib/store.ts';
import { persist, saved } from '../lib/persist.ts';
import { on } from '../lib/bus.ts';
import { tintOf } from '../lib/tint.ts';
import { player } from '../player/index.ts';
import { focus, liveSpan } from '../focus/index.tsx';
import type { Track } from '../shared/types.ts';
import { addMonths, dayFrom, dayOf, isBlank, monthOf, putFocus, putPlay, readMonth, setTint, tidy, PLAIN, PLAY_FROM, type Day, type DayDoc, type FocusSpan, type MonthDoc } from './model.ts';

/** The song sounding now. `heard` is in ms; `since` runs on the steady clock, which stops when the computer sleeps, as the music does. */
export interface Live { at: number; track: Track; tint: string; heard: number; since: number | null }
export const days = createStore<{ /** Goes up with every change to any month. */ rev: number; live: Live | null }>({ rev: 0, live: null });

const docs = new Map<string, MonthDoc>();
const cells = new Map<string, Store<{ doc: MonthDoc }>>();
/** Made-up days must never reach the disk. */
let pretend = false;

export function monthDoc(month: string): MonthDoc {
  let d = docs.get(month); if (!d) docs.set(month, (d = pretend ? readMonth(null) : readMonth(saved(`days-${month}`)))); return d;
}
export function change(month: string, fn: (d: MonthDoc) => MonthDoc): void {
  const was = monthDoc(month), next = fn(was); if (next === was) return;
  if (!pretend) { // the cell is made first, so that persist() compares the change with what is on disk
    let c = cells.get(month); if (!c) { cells.set(month, (c = createStore({ doc: was }))); persist(c, `days-${month}`, (s) => s.doc, () => ({})); }
    c.set({ doc: next });
  }
  docs.set(month, next); days.set((s) => ({ rev: s.rev + 1 }));
}

// ---- music ---------------------------------------------------------------------------------------------------------
const heardMs = (l: Live) => l.heard + (l.since == null ? 0 : performance.now() - l.since);
let beat: ReturnType<typeof setInterval> | undefined;

function colour(track: Track, at: number): void {
  if (!track.cover) return;
  void tintOf(track.cover).then(({ paint }) => { const l = days.get().live; if (l?.track.id === track.id && l.tint !== paint) days.set({ live: { ...l, tint: paint } }); change(monthOf(dayOf(at)), (d) => setTint(d, track.id, paint)); });
}
/** Writes the song that is still sounding, so a crash costs seconds and not the song. One that is held has been written when it stopped. */
function checkpoint(): void { const l = days.get().live; if (l && l.since != null && heardMs(l) >= PLAY_FROM * 1000) change(monthOf(dayOf(l.at)), (d) => putPlay(d, l.at, heardMs(l) / 1000, l.track, l.tint === PLAIN ? undefined : l.tint)); }
function started(track: Track): void {
  const l = days.get().live; if (l?.track.id === track.id) return; // the same song sounding again after a pause
  if (l) ended(l.track, l.at, heardMs(l) / 1000);
  const at = Date.now(); days.set({ live: { at, track, tint: PLAIN, heard: 0, since: performance.now() } }); colour(track, at);
  clearInterval(beat); beat = setInterval(checkpoint, 20_000);
}
function ended(track: Track, startedAt: number, seconds: number): void {
  const l = days.get().live, mine = l?.track.id === track.id ? l : null, at = startedAt > 1e12 ? startedAt : mine?.at ?? Date.now() - seconds * 1000;
  const sec = Number.isFinite(seconds) ? seconds : mine ? heardMs(mine) / 1000 : 0;
  if (mine) { clearInterval(beat); days.set({ live: null }); if (mine.at !== at) change(monthOf(dayOf(mine.at)), (d) => putPlay(d, mine.at, 0, track)); }
  change(monthOf(dayOf(at)), (d) => tidy(putPlay(d, at, sec, track, mine && mine.tint !== PLAIN ? mine.tint : undefined)));
  if (sec >= PLAY_FROM && (!mine || mine.tint === PLAIN)) colour(track, at);
}

let begun = false;
export function startRecording(): void {
  if (begun) return; begun = true;
  on('track:start', (e) => started(e.track));
  on('track:end', (e) => ended(e.track, e.startedAt, e.seconds));
  player.subscribe((s, p) => { const l = days.get().live; if (!l || s.playing === p.playing) return; if (s.playing && l.since == null) days.set({ live: { ...l, since: performance.now() } }); else if (!s.playing && l.since != null) { checkpoint(); days.set({ live: { ...l, heard: heardMs(l), since: null } }); } });
  on('focus:end', (e) => { const span: FocusSpan = { at: e.startedAt, sec: e.seconds, note: e.note, planned: e.planned, finished: e.finished, parts: (e as { parts?: [number, number][] }).parts }; change(monthOf(dayOf(e.startedAt)), (d) => putFocus(d, span)); });
  // These run before the page writes its waiting documents, so the song sounding at the last moment is among them.
  addEventListener('pagehide', checkpoint); document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });
}

// ---- reading -------------------------------------------------------------------------------------------------------
/** The diary of version 3, one text per day. The shell put it there (electron/v3/written.ts) and nothing writes to it. */
const diary = (): Record<string, unknown> => (pretend ? undefined : saved<Record<string, unknown>>('diary')) ?? {};
const wrote = (key: string) => { const note = diary()[key]; return typeof note === 'string' && note ? { note } : undefined; };
const firstPage = (): string | undefined => Object.keys(diary()).sort()[0];
const made = new WeakMap<DayDoc, Day>();
/** The same object as long as the day has not changed, so its record is not painted again. */
export function dayAt(key: string): Day {
  const doc = monthDoc(monthOf(key)), d = doc.days[key]; if (!d) return { key, plays: [], focus: [], ...wrote(key) };
  let day = made.get(d); if (!day) made.set(d, (day = { ...dayFrom(doc, key), ...wrote(key) })); return day;
}
/** Today as it stands this second: what is saved, the song sounding and the session running. */
export function dayNow(now = Date.now()): Day {
  const key = dayOf(now), day = dayAt(key), l = days.get().live, f = liveSpan(now), plays = [...day.plays], spans = [...day.focus];
  if (l && dayOf(l.at) === key) { const i = plays.findIndex((p) => p.at === l.at && p.track.id === l.track.id), p = { at: l.at, sec: Math.max(1, heardMs(l) / 1000), track: l.track, tint: l.tint }; if (i < 0) plays.push(p); else plays[i] = p; }
  if (f && dayOf(f.at) === key) spans.push({ ...f, sec: Math.max(1, f.sec) });
  return { ...day, plays, focus: spans };
}
/** The first month with anything in it. Documents cannot be listed, so this looks back ten years once. */
let first: string | null = null;
export function firstMonth(now = Date.now()): string {
  const here = monthOf(dayOf(now)); if (first) return first < here ? first : here;
  let m = here; for (let i = 0; i < 120; i++) { const k = addMonths(here, -i); if (docs.has(k) ? Object.keys(docs.get(k)!.days).length : !pretend && saved(`days-${k}`)) m = k; }
  const page = firstPage(); if (page && monthOf(page) < m) m = monthOf(page);
  return (first = m);
}
/** The first day that was ever kept, null when there is none. */
export function firstDay(now = Date.now()): string | null { const d = Object.keys(monthDoc(firstMonth(now)).days).sort()[0], kept = d && !isBlank(dayAt(d)) ? d : null, page = firstPage(); return page && (!kept || page < kept) ? page : kept; }

/** Re-renders when anything recorded changes. */
export const useRev = (): number => days.use((s) => s.rev);
/** Re-renders when a song or a session starts or ends. */
export function useLive(): unknown { const song = days.use((s) => s.live), session = focus.use((s) => [s.mode, s.startedAt, s.pausedAt, s.note].join(' ')); return song?.at ? `${song.at} ${song.since} ${song.tint} ${session}` : session; }

/** Development only: replaces everything with made-up months and stops writing. */
export function pretendDays(months: Record<string, MonthDoc>): void { pretend = true; first = null; docs.clear(); for (const [k, d] of Object.entries(months)) docs.set(k, d); days.set((s) => ({ rev: s.rev + 1 })); }
