// The running timer: holds the state, looks at it when something is due, and tells the rest of the cabin.
import { useEffect, useState } from 'react';
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { emit } from '../lib/bus.ts';
import { bridge } from '../bridge/index.ts';
import { effect } from '../ambience/index.ts';
import { BEAT, CHOICES, IDLE, RECORDED_FROM, begin, doneWords, dueAt, elapsedMs, keepGoing, nextLook, parts, pause, read, rememberNote, rest, resume, revive, reviveChoices, shift, stop, tick, waits, watchClock, type Choices, type Happened, type Run, type Step, type Watch } from './machine.ts';

export interface FocusState extends Run {
  mode: 'idle' | 'focus' | 'break';
  /** Epoch ms. */
  startedAt: number;
  /** Planned length in seconds, null when counting up. */
  length: number | null;
  /** Epoch ms when paused, otherwise null; `held` is the total paused time in ms before that. */
  pausedAt: number | null; held: number;
  note: string;
  /** Rounds finished since the last long break. */
  round: number;
  /** Preferences, saved. `every: 0` means no long breaks. */
  focusMin: number; breakMin: number; longMin: number; every: number; countUp: boolean; autoBreak: boolean; chime: number;
  /** Past notes offered again. */
  recent: string[];
}
export const focus = createStore<FocusState>({ ...IDLE, ...CHOICES });

const run = (s: FocusState): Run => ({ mode: s.mode, startedAt: s.startedAt, length: s.length, pausedAt: s.pausedAt, held: s.held, note: s.note, round: s.round, rangAt: s.rangAt, stay: s.stay, cuts: s.cuts, seenAt: s.seenAt, endedAt: s.endedAt });
const choices = (s: FocusState): Choices => ({ focusMin: s.focusMin, breakMin: s.breakMin, longMin: s.longMin, every: s.every, countUp: s.countUp, autoBreak: s.autoBreak, chime: s.chime, recent: s.recent });

/** The present moment. A clock that was set back takes the running session with it. */
let watch: Watch | null = null;
function present(): number {
  const now = Date.now(), w = watchClock(watch, now, performance.now()); watch = w.watch;
  if (w.moved) focus.set(shift(run(focus.get()), w.moved));
  return now;
}

/** Set by whoever can say it better than a banner of the system: the room on screen, the cat on the desktop. */
export const sayer: { on: (() => boolean)[] } = { on: [] };
function tell(h: Happened): void {
  if (h.type === 'focus:start') emit('focus:start', { minutes: h.minutes, note: h.note });
  else if (h.type === 'focus:end') { if (h.seconds >= RECORDED_FROM) focus.set((s) => ({ recent: rememberNote(s.recent, h.note) })); const { type: _, ...e } = h; emit('focus:end', e); } // `parts` rides along for the day's record
  else if (h.type === 'break:start') emit('break:start', { minutes: h.minutes });
  else if (h.type === 'break:end') emit('break:end', { out: h.out });
  else {
    const s = focus.get(); if (s.chime > 0) effect('chime', s.chime);
    if (sayer.on.some((f) => f())) return;
    if (h.what === 'break') bridge.app.notify('歇好了', '回来接着做。');
    else bridge.app.notify(doneWords(s.note, s.length ?? 0), '歇一会儿，还是再做一会儿？');
  }
}
function apply(s: Step): void {
  const was = focus.get(), r = s.run;
  // A look that changed nothing is only written down now and then: every write reaches the disk.
  const quiet = !s.happened.length && r.mode === was.mode && r.startedAt === was.startedAt && r.length === was.length && r.pausedAt === was.pausedAt && r.stay === was.stay && r.held === was.held && r.rangAt === was.rangAt;
  if (!quiet || r.seenAt - was.seenAt >= BEAT * .9) focus.set(r);
  for (const h of s.happened) tell(h);
  arrange();
}
/** Bring everything up to date. Cheap, and right however late it comes. */
export function beat(): void { const now = present(), s = focus.get(); if (s.mode === 'idle') return; apply(tick(run(s), now, s)); }

let timer: ReturnType<typeof setTimeout> | undefined, worker: Worker | null | undefined;
function arrange(): void {
  const s = focus.get(), ms = nextLook(run(s), Date.now(), s); clearTimeout(timer);
  if (ms == null) { worker?.postMessage(null); return; }
  if (worker === undefined) try { worker = new Worker(new URL('./alarm.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = beat; worker.onerror = () => { worker = null; }; } catch { worker = null; }
  timer = setTimeout(beat, ms + 4); worker?.postMessage(ms + 4);
}

let begun = false;
export function initFocus(): void {
  if (begun) return; begun = true;
  persist(focus, 'focus', (s) => { const { autoBreak, ...c } = choices(s); return { ...run(s), ...c, rests: autoBreak }; }, (d) => { const r = revive(d); return { ...r, ...reviveChoices(d) }; });
  // A session that ended while the app was closed is handed over once everyone who records it is listening.
  queueMicrotask(beat);
  const stamp = () => { if (focus.get().mode !== 'idle') focus.set({ seenAt: present() }); };
  addEventListener('pagehide', stamp); addEventListener('focus', beat); document.addEventListener('visibilitychange', () => { if (document.hidden) stamp(); else beat(); });
  // Switched on while the bell waits for an answer: the half minute begins now.
  focus.subscribe((s, p) => { if (s.autoBreak === p.autoBreak || s.mode === 'idle') return; if (s.autoBreak && waits(s)) focus.set({ rangAt: Date.now() }); arrange(); });
}

/** Seconds since the start without pauses, seconds left (negative when over time, null when counting up), 0…1 progress. */
export function reading(now = Date.now()): { elapsed: number; left: number | null; progress: number } { return read(run(focus.get()), now); }
/** Re-renders once per second while running, right after the second has passed. */
export function useReading(): { elapsed: number; left: number | null; progress: number } {
  const s = focus.use((f) => ({ mode: f.mode, startedAt: f.startedAt, length: f.length, pausedAt: f.pausedAt, held: f.held })), [, again] = useState(0), live = s.mode !== 'idle' && s.pausedAt == null;
  useEffect(() => {
    if (!live) return; let t: ReturnType<typeof setTimeout>;
    const wait = () => { t = setTimeout(() => { beat(); again((n) => n + 1); wait(); }, 1006 - (elapsedMs(focus.get(), Date.now()) % 1000)); };
    const see = () => { clearTimeout(t); if (!document.hidden) { again((n) => n + 1); wait(); } };
    if (!document.hidden) wait(); document.addEventListener('visibilitychange', see); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', see); };
  }, [live, s.startedAt, s.held]);
  return reading();
}

const act = (fn: (r: Run, now: number, s: FocusState) => Step) => { beat(); const now = present(), s = focus.get(); apply(fn(run(s), now, s)); };
export function startFocus(p: { minutes?: number | null; note?: string } = {}): void { act((r, now, s) => begin(r, now, { minutes: p.minutes === undefined ? (s.countUp ? null : s.focusMin) : p.minutes, note: p.note ?? s.note })); }
export function startBreak(minutes?: number): void { act((r, now, s) => rest(r, now, s, minutes)); }
export function pauseFocus(): void { act(pause); }
export function resumeFocus(): void { act(resume); }
/** Ends the session and records it. Ends a break as well. */
export function stopFocus(): void { act(stop); }
/** Go on past the planned end without the break starting by itself. */
export function stayFocus(): void { act(keepGoing); }
/** The session running now, in the shape the day's record keeps. */
export function liveSpan(now = Date.now()): { at: number; sec: number; note: string; planned: number | null; finished: boolean; parts: [number, number][] } | null {
  const s = focus.get(); if (s.mode !== 'focus') return null; if (waits(s)) now = Math.min(now, dueAt(s)); // the bell waits for an answer, and that is not work
  const r = run(s), sec = elapsedMs(r, now) / 1000; return { at: r.startedAt, sec, note: r.note, planned: r.length, finished: r.length != null && sec >= r.length, parts: parts(r, r.pausedAt ?? now) };
}
