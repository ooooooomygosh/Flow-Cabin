// The timer as a pure state machine. Every function takes the present moment and returns the next state plus what
// happened, so nothing here depends on how often, how late or whether it is called at all.
import { minutes } from '../lib/format.ts';

export const MIN = 60_000;
export const LEAST = 5, MOST = 240;
/** Shorter sessions leave no trace. Seconds. */
export const RECORDED_FROM = 60;
/** How long the end of a session waits for an answer before the break starts by itself, where somebody has switched that on. */
export const CHOICE = 30_000;
/** The state is stamped this often while something runs, so a crash or a power cut loses no more than this. */
export const BEAT = 20_000;
/** No stamp for this long: the computer slept, or the app was closed. */
const AWAY = 5 * MIN;
/** A planned end missed by more than this while away is settled quietly, without a chime or over time. */
const STALE = 10 * MIN;
/** Counting up has no planned end, so a longer absence than this ends it where it was last seen. */
const COUNT_AWAY = 60 * MIN;
const PAUSE_LIMIT = 6 * 60 * MIN;
/** After this much time off, the count towards a long break starts again. */
const REST_RESET = 3 * 60 * MIN;
/** Counting up earns a round once it is about as long as a short session. Seconds. */
const COUNT_ROUND = 15 * 60;
const YEAR = 366 * 864e5;

export interface Run {
  mode: 'idle' | 'focus' | 'break';
  startedAt: number;
  length: number | null;
  pausedAt: number | null; held: number;
  note: string;
  round: number;
  /** When the end was announced, null before that. */
  rangAt: number | null;
  /** Chose to go on past the end: from there on it counts, and the break does not start by itself. */
  stay: boolean;
  /** Finished pauses as [from, to], epoch ms. */
  cuts: [number, number][];
  /** Last moment the timer was alive. */
  seenAt: number;
  /** When the last session or break ended. */
  endedAt: number;
}
export interface Prefs { breakMin: number; longMin: number; /** 0: no long breaks. */ every: number; autoBreak: boolean }

export type Happened =
  | { type: 'focus:start'; minutes: number | null; note: string }
  /** `planned` is in seconds, like `seconds`. `parts` are the stretches between pauses as [epoch ms, seconds]. */
  | { type: 'focus:end'; startedAt: number; seconds: number; planned: number | null; note: string; finished: boolean; parts: [number, number][] }
  | { type: 'break:start'; minutes: number }
  /** `out`: it ran out by itself. Otherwise somebody ended it. */
  | { type: 'break:end'; out: boolean }
  | { type: 'ring'; what: 'focus' | 'break' };
export interface Step { run: Run; happened: Happened[] }

export const IDLE: Run = { mode: 'idle', startedAt: 0, length: null, pausedAt: null, held: 0, note: '', round: 0, rangAt: null, stay: false, cuts: [], seenAt: 0, endedAt: 0 };

export const clampMinutes = (m: number) => Math.max(LEAST, Math.min(MOST, Math.round(m)));
const step = (run: Run, ...happened: Happened[]): Step => ({ run, happened });

/** Milliseconds worked or rested so far, pauses taken out. */
export function elapsedMs(r: Run, now: number): number {
  if (r.mode === 'idle') return 0;
  return Math.max(0, (r.pausedAt ?? now) - r.startedAt - r.held);
}
/** Whole seconds, rounded so that a fresh 25 minutes reads 25:00 and the end reads 0:00. `left` is negative when over time. */
export function read(r: Run, now: number): { elapsed: number; left: number | null; progress: number } {
  if (r.mode === 'idle') return { elapsed: 0, left: null, progress: 0 };
  const ms = elapsedMs(r, now), elapsed = Math.floor(ms / 1000);
  if (r.length == null) return { elapsed, left: null, progress: (ms / 3_600_000) % 1 };
  return { elapsed, left: Math.ceil((r.length * 1000 - ms) / 1000) || 0, progress: r.length ? Math.min(1, ms / 1000 / r.length) : 1 };
}
/** The moment the plan is fulfilled, if nothing is paused again. */
export const dueAt = (r: Run) => (r.length == null ? Infinity : r.startedAt + r.held + r.length * 1000);

/** The end has rung and nobody has answered yet. */
export const waits = (r: Pick<Run, 'mode' | 'rangAt' | 'stay' | 'pausedAt'>): boolean => r.mode === 'focus' && r.rangAt != null && !r.stay && r.pausedAt == null;
/** The stretches that were really worked, with pauses cut out. */
export function parts(r: Run, end: number): [number, number][] {
  const out: [number, number][] = []; let from = r.startedAt;
  const add = (to: number) => { const sec = Math.round((to - from) / 1000); if (sec > 0) out.push([from, sec]); };
  for (const [a, b] of r.cuts) { if (a >= end) break; add(a); from = Math.max(from, b); }
  if (from < end) add(end);
  return out;
}

/** The answer to the bell may take an hour, and that hour was not work: without a word the plan was enough. */
function close(r: Run, now: number): Step {
  const at = waits(r) ? Math.min(now, dueAt(r)) : now;
  const end = r.pausedAt == null ? at : Math.min(at, r.pausedAt), seconds = Math.round(elapsedMs({ ...r, pausedAt: null }, end) / 1000);
  // A pause still open has not been added to `held`, so measuring up to its start is already right.
  const finished = r.length == null || seconds >= r.length, counts = finished && seconds >= (r.length == null ? COUNT_ROUND : RECORDED_FROM);
  return step({ ...IDLE, note: r.note, round: r.round + (counts ? 1 : 0), seenAt: at, endedAt: end }, { type: 'focus:end', startedAt: r.startedAt, seconds, planned: r.length, note: r.note, finished, parts: parts(r, end) });
}

/** Ends whatever is running. A session is handed over for the record; a break just ends. */
export function stop(r: Run, now: number): Step {
  if (r.mode === 'focus') return close(r, now);
  if (r.mode === 'break') return step({ ...IDLE, note: r.note, round: r.round, seenAt: now, endedAt: now }, { type: 'break:end', out: false });
  return step(r);
}

export function begin(r: Run, now: number, p: { minutes: number | null; note: string }): Step {
  const before = stop(r, now), rested = r.mode === 'idle' && r.endedAt > 0 && now - r.endedAt > REST_RESET;
  const minutes = p.minutes == null ? null : clampMinutes(p.minutes), note = p.note.trim();
  return { run: { ...IDLE, mode: 'focus', startedAt: now, length: minutes == null ? null : minutes * 60, note, round: rested ? 0 : before.run.round, seenAt: now, endedAt: before.run.endedAt }, happened: [...before.happened, { type: 'focus:start', minutes, note }] };
}

/** How long the next break is: long after every N rounds. */
export function breakLength(round: number, p: Prefs): { minutes: number; long: boolean } {
  const long = p.every > 0 && round >= p.every;
  return { minutes: long ? p.longMin : p.breakMin, long };
}
export function rest(r: Run, now: number, p: Prefs, minutes?: number, endedAt = now): Step {
  const before = r.mode === 'focus' ? close(r, endedAt) : stop(r, now), next = breakLength(before.run.round, p), m = Math.max(1, Math.min(MOST, Math.round(minutes ?? next.minutes)));
  return { run: { ...before.run, mode: 'break', startedAt: now, length: m * 60, round: next.long ? 0 : before.run.round, seenAt: now }, happened: [...before.happened, { type: 'break:start', minutes: m }] };
}

export function pause(r: Run, now: number): Step { return r.mode === 'focus' && r.pausedAt == null ? step({ ...r, pausedAt: Math.max(now, r.startedAt), seenAt: now }) : step(r); }
export function resume(r: Run, now: number): Step {
  if (r.mode !== 'focus' || r.pausedAt == null) return step(r);
  const to = Math.max(now, r.pausedAt);
  return step({ ...r, pausedAt: null, held: r.held + to - r.pausedAt, cuts: to - r.pausedAt >= 1000 ? [...r.cuts, [r.pausedAt, to]] : r.cuts, seenAt: now, stay: r.stay || r.rangAt != null }); // coming back after the end is a choice to go on
}
/** Go on past the end: nothing starts by itself any more. */
export const keepGoing = (r: Run): Step => (r.mode === 'focus' ? step({ ...r, stay: true }) : step(r));

/** Move the whole session along the clock, after the clock itself was moved. */
export function shift(r: Run, ms: number): Run {
  if (!ms || r.mode === 'idle') return { ...r, seenAt: r.seenAt + ms };
  return { ...r, startedAt: r.startedAt + ms, pausedAt: r.pausedAt == null ? null : r.pausedAt + ms, rangAt: r.rangAt == null ? null : r.rangAt + ms, seenAt: r.seenAt + ms, cuts: r.cuts.map(([a, b]): [number, number] => [a + ms, b + ms]) };
}

/** Bring the state up to date. Safe to call at any moment, any number of times. */
export function tick(r: Run, now: number, p: Prefs): Step {
  if (r.mode === 'idle') return step(r);
  // The clock was set back while the app was closed. (While it runs, the watch below catches this to the millisecond.)
  if (now < r.seenAt - 1500) r = shift(r, now - r.seenAt);
  const away = now - r.seenAt, due = dueAt(r), over = now - due, seen = { ...r, seenAt: now };
  if (r.mode === 'break') {
    if (over < 0) return step(seen);
    const run = { ...stop(r, now).run, endedAt: due }, end: Happened = { type: 'break:end', out: true };
    return over > STALE ? step(run, end) : step(run, end, { type: 'ring', what: 'break' });
  }
  if (r.pausedAt != null) return now - r.pausedAt > PAUSE_LIMIT ? close(r, r.pausedAt) : step(seen);
  if (r.length == null) return away > COUNT_AWAY ? close(r, r.seenAt) : step(seen);
  if (over < 0) return step(seen);
  // Nobody was here when it ended: close it at the planned end, or where over time was last seen.
  if (away > AWAY && over > STALE) return close(r, Math.max(due, r.seenAt));
  if (r.rangAt == null) return step({ ...seen, rangAt: now }, { type: 'ring', what: 'focus' });
  // No answer means the plan was enough, so the half minute of waiting is not counted as work.
  if (p.autoBreak && !r.stay && now - r.rangAt >= CHOICE) return rest(r, now, p, undefined, due);
  return step(seen);
}

/** Milliseconds until the state has to be looked at again, null when nothing runs. */
export function nextLook(r: Run, now: number, p: Prefs): number | null {
  if (r.mode === 'idle') return null;
  let ms = BEAT;
  if (r.pausedAt == null) {
    const due = dueAt(r);
    if (due > now) ms = Math.min(ms, due - now);
    else if (r.mode === 'break' || r.rangAt == null) ms = 0;
    else if (p.autoBreak && !r.stay) ms = Math.min(ms, r.rangAt + CHOICE - now);
  }
  return Math.max(0, Math.ceil(ms));
}

/**
 * Tells a moved clock from passing time by holding it against a clock nobody can set. Going back is always a change.
 * Going forward looks just like sleep, so it counts as time, unless the same step is later taken back.
 */
export interface Watch { wall: number; mono: number; leap: number }
export function watchClock(w: Watch | null, wall: number, mono: number): { watch: Watch; moved: number } {
  if (!w) return { watch: { wall, mono, leap: 0 }, moved: 0 };
  const off = wall - (w.wall + (mono - w.mono));
  if (off > 2000) return { watch: { wall, mono, leap: off }, moved: 0 };
  if (off < -1500) { const undone = w.leap > 0 && Math.abs(off + w.leap) < 3000; return { watch: { wall, mono, leap: 0 }, moved: undone ? 0 : off }; }
  return { watch: { wall, mono, leap: w.leap }, moved: 0 };
}

/** A saved session, or idle when the document makes no sense. */
export function revive(d: unknown): Run {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>, num = (v: unknown, or = 0) => (typeof v === 'number' && Math.abs(v) < 8.64e15 ? v : or); // as far as a date reaches
  const note = typeof o.note === 'string' ? o.note : '', idle: Run = { ...IDLE, round: Math.max(0, Math.round(num(o.round))), endedAt: num(o.endedAt) };
  const length = o.length == null ? null : num(o.length, -1), startedAt = num(o.startedAt), seenAt = num(o.seenAt);
  if ((o.mode !== 'focus' && o.mode !== 'break') || startedAt <= 0 || (length != null && length <= 0) || (o.mode === 'break' && length == null)) return idle;
  const cuts = Array.isArray(o.cuts) ? (o.cuts as unknown[]).filter((c): c is [number, number] => Array.isArray(c) && num(c[0]) > 0 && num(c[1]) >= num(c[0])) : [];
  return { ...idle, mode: o.mode, startedAt, length, pausedAt: o.pausedAt == null ? null : num(o.pausedAt) || null, held: Math.max(0, num(o.held)), note, rangAt: o.rangAt == null ? null : num(o.rangAt) || null, stay: o.stay === true, cuts, seenAt: seenAt > startedAt && seenAt - startedAt < YEAR ? seenAt : startedAt }; // the whole session would be moved by what is wrong here
}

export interface Choices extends Prefs { focusMin: number; countUp: boolean; chime: number; recent: string[] }
export const CHOICES: Choices = { focusMin: 25, breakMin: 5, longMin: 15, every: 4, countUp: false, autoBreak: false, chime: .6, recent: [] };
/** Saved preferences, each checked on its own. The break that starts by itself used to be on without anybody having asked for it, so what older versions saved as `autoBreak` is not taken over: it counts once it is written as `rests`. */
export function reviveChoices(d: unknown): Choices {
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  const n = (k: keyof Choices, lo: number, hi: number, whole = true) => { const v = o[k], or = CHOICES[k] as number; if (typeof v !== 'number' || !Number.isFinite(v)) return or; const c = Math.max(lo, Math.min(hi, v)); return whole ? Math.round(c) : c; };
  return { focusMin: n('focusMin', LEAST, MOST), breakMin: n('breakMin', 1, 60), longMin: n('longMin', 5, 90), every: n('every', 0, 8), countUp: o.countUp === true, autoBreak: o.rests === true, chime: n('chime', 0, 1, false), recent: Array.isArray(o.recent) ? o.recent.filter((r): r is string => typeof r === 'string' && !!r.trim()).slice(0, 12) : [] };
}

/** What is said when the plan is fulfilled: what was done and for how long. A long note is cut, so that the time stays in sight. */
export function doneWords(note: string, sec: number): string {
  const all = [...note.trim()], long = all.length > 16; return all.length ? `「${long ? `${all.slice(0, 15).join('')}…` : all.join('')}」做了 ${minutes(sec / 60)}` : `${minutes(sec / 60)}到了`;
}

/** The same on the slip, where it stands above what can be done next. */
export function slipWords(note: string, sec: number): string {
  const all = [...note.trim()], t = minutes(sec / 60); return !all.length ? `做了 ${t}` : `${all.length > 18 ? `${all.slice(0, 17).join('')}…` : all.join('')}，${t}`;
}

/** The most recent notes, newest first, narrowed by what has been typed so far. */
export function offerNotes(recent: string[], typed: string, n = 4): string[] {
  const q = typed.trim().toLowerCase();
  return recent.filter((r) => r !== typed.trim() && (!q || r.toLowerCase().includes(q))).slice(0, n);
}
export const rememberNote = (recent: string[], note: string): string[] => (note.trim() ? [note.trim(), ...recent.filter((r) => r !== note.trim())].slice(0, 12) : recent);
