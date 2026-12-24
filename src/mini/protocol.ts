// What the main window and the small one say to each other. The small window keeps its own clock from a time base,
// so it stays smooth while the main window is hidden and its timers are slowed down.
import { minutes } from '../lib/format.ts';
import type { LyricLine } from '../lyrics/index.tsx';
import type { Pets } from './pets.ts';

export const CHANNEL = 'cabin-mini';
export interface MiniTrack { id: string; title: string; artist: string; /** For the sleeve of a record without a picture. */ album?: string; cover?: string; hearted: boolean }
export interface MiniFocus { mode: 'focus' | 'break'; running: boolean; elapsed: number; /** null when counting up. */ left: number | null; stamp: number; note: string; /** The planned time is over and nobody has said yet what comes next. */ rang: boolean }
export interface MiniState {
  t: 'state'; track: MiniTrack | null; playing: boolean; error?: string;
  /** Song position in seconds at `stamp` (epoch ms). */
  at: number; stamp: number; duration: number;
  focus: MiniFocus | null; tint: { ground: string; accent: string };
  pets: Pets; style: string;
  /** What a press starts: minutes (0: without an end), what stands in the line at the timer, and how it goes on after a break or a stretch. */
  plan: { focus: number; rest: number; next: string | null; again: 'same' | 'next' | null };
  /** Work that was finished, or a break that is over (`rested`), and not looked at yet. */
  done: { at: number; rested?: boolean } & Words | null;
}
/** What the letter says: the thing, which may be cut, and the time, which never is. As on the slip in the house. */
export interface Words { what: string; time: string }
export const wordsOf = (note: string, sec: number): Words => { const what = note.trim(), t = minutes(sec / 60); return what ? { what, time: `，${t}` } : { what: `做了 ${t}`, time: '' }; };
/** So much of it as stands on one line with the time after it: thirteen characters, or twice as many Latin letters. */
export function brief(what: string, room = 26): string { const all = [...what], wide = (c: string) => (c > '\u2000' ? 2 : 1); if (all.reduce((n, c) => n + wide(c), 0) <= room) return what; let n = 2, i = 0; while (n + wide(all[i]) <= room) n += wide(all[i++]); return `${all.slice(0, i).join('').trimEnd()}…`; }
/** Whoever has ticked off the last thing goes on with the next one, if there is one. */
export const onward = (ticked: boolean, next: boolean): MiniState['plan']['again'] => (!ticked ? 'same' : next ? 'next' : null);
/** The whole text goes over once per song: the current line, its words and translation are read from it by time. */
export interface MiniWords { t: 'words'; trackId: string | null; lines: LyricLine[]; offset: number; translation: boolean }
export type FromHost = MiniState | MiniWords | { t: 'beat'; v: number } | { t: 'here' } | { t: 'bye' };
export type Command = 'toggle' | 'next' | 'prev' | 'seek' | 'heart' | 'focus' | 'begin' | 'again' | 'rest' | 'stay' | 'stop' | 'read' | 'show' | 'close';
export type FromMini = { t: 'hello' } | { t: 'ping' } | { t: 'gone' } | { t: 'do'; what: Command; at?: number } | { t: 'pets'; set: Partial<Pets> } | { t: 'put'; /** Songs that were dropped on an animal: they are played. */ ids: string[] };

export function songTime(s: Pick<MiniState, 'at' | 'stamp' | 'playing' | 'duration'>, now = Date.now()): number {
  const v = s.playing ? s.at + Math.max(0, now - s.stamp) / 1000 : s.at; return Math.max(0, s.duration ? Math.min(s.duration, v) : v);
}
export function focusTime(f: MiniFocus, now = Date.now()): number {
  const d = f.running ? Math.max(0, now - f.stamp) / 1000 : 0; return f.left == null ? f.elapsed + d : f.left - d;
}
/** Index of the line to show at `t`, -1 before the first and in a long gap. */
export function lineAt(lines: LyricLine[], t: number): number {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].start <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  if (at < 0) return -1;
  const end = Math.max(lines[at].end, lines[at].start + 1), next = lines[at + 1]?.start ?? Infinity;
  return next - end > 5 && t > end + 1.5 ? -1 : lines[at].text.trim() ? at : -1;
}
/** 0…1 of a word that has been sung. */
export const sung = (w: { start: number; end: number }, t: number) => (t <= w.start ? 0 : t >= w.end ? 1 : (t - w.start) / (w.end - w.start));
/** Worth telling the small window: something it cannot work out from its own clock. */
export function changed(a: MiniState | null, b: MiniState): boolean {
  if (!a || a.playing !== b.playing || a.error !== b.error || Math.abs(a.duration - b.duration) > .05 || a.tint.ground !== b.tint.ground) return true;
  const p = a.track, q = b.track; if (p?.id !== q?.id || p?.title !== q?.title || p?.cover !== q?.cover || p?.hearted !== q?.hearted) return true;
  if (a.style !== b.style || a.done?.at !== b.done?.at || a.done?.what !== b.done?.what || (['who', 'size', 'card', 'typeAlong'] as const).some((k) => a.pets[k] !== b.pets[k]) || (['focus', 'rest', 'next', 'again'] as const).some((k) => a.plan[k] !== b.plan[k])) return true;
  const f = a.focus, g = b.focus; if (f?.rang !== g?.rang || f?.note !== g?.note) return true; if (f?.mode !== g?.mode || f?.running !== g?.running || (f && g && ((f.left == null) !== (g.left == null) || Math.abs(focusTime(f, g.stamp) - focusTime(g, g.stamp)) > 1.2))) return true;
  return Math.abs(songTime(a, b.stamp) - b.at) > .3;
}
