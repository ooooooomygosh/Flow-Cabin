// The paper that stays: one ticket for every journey, to the last station that was reached.
import { stopAt, whereAt, type Journey } from './journey.ts';
import { LINES, lineOf } from './lines.ts';

export interface Ticket {
  /** Number printed on it, counting from 1. */ no: number;
  /** When the train left and when one got off, epoch ms. */ from: number; till: number;
  /** Line id and station. */ line: string; to: string;
  /** Minutes travelled, pauses left out. */ min: number;
  note: string;
  /** The journey was planned to go further. */ early: boolean;
}
/** null when no station was reached: there is nothing to punch. */
export function ticketFor(j: Journey, e: { startedAt: number; seconds: number; endedAt: number; note: string; no: number; /** Chose to go on past the destination. */ on?: boolean }): Ticket | null {
  const w = whereAt(j, e.seconds, e.on && j.length != null && e.seconds > j.length); if (!w.n) return null;
  return { no: e.no, from: e.startedAt, till: Math.max(e.startedAt, e.endedAt), line: j.line.id, to: stopAt(j, w.n).name, min: Math.max(1, Math.round(e.seconds / 60)), note: e.note.trim(), early: j.length != null && e.seconds < j.length - .5 };
}
const MOST = 800;
/** Newest first. The number goes on counting when old ones have been let go. */
export const keep = (all: Ticket[], t: Ticket): Ticket[] => [t, ...all.filter((x) => x.from !== t.from)].slice(0, MOST);
export const nextNo = (all: Ticket[]): number => all.reduce((n, t) => Math.max(n, t.no), 0) + 1;
export const totalMinutes = (all: Ticket[]): number => all.reduce((n, t) => n + t.min, 0);

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);
/** Saved tickets, each looked at on its own: a torn one is left out, the rest stay. */
export function reviveTickets(d: unknown): Ticket[] {
  if (!Array.isArray(d)) return []; const out: Ticket[] = [];
  for (const o of d as Partial<Ticket>[]) { if (!o || typeof o !== 'object') continue; const from = num(o.from, 1, 9e15), min = num(o.min, 1, 1e5); if (from == null || min == null || typeof o.to !== 'string' || !o.to || !LINES.some((l) => l.id === o.line)) continue;
    out.push({ no: Math.round(num(o.no, 1, 1e7) ?? 1), from, till: num(o.till, from, 9e15) ?? from + min * 60_000, line: o.line!, to: o.to.slice(0, 8), min: Math.round(min), note: typeof o.note === 'string' ? o.note.slice(0, 200) : '', early: o.early === true }); }
  return out.sort((a, b) => b.from - a.from).slice(0, MOST);
}

/** On its way: which line, and what the ride has done to the sound of the wheels. */
export interface Ride { line: string; /** Level the ride itself has set, 0 while it has set none, null once the sound is the listener's business. */ sound: number | null }
export function reviveRide(d: unknown): Ride | null { const o = d as Partial<Ride> | null; return o && typeof o === 'object' && typeof o.line === 'string' ? { line: lineOf(o.line).id, sound: num(o.sound, 0, 1) } : null; }

/** The wheels are heard only in a room that is silent otherwise. As soon as the listener touches that sound, or something else is on when it would
 *  come up, the ride keeps its hands off, so at the end every level is what it was. `set` is missing when nothing has to change. */
export function wheels(want: number, levels: Partial<Record<string, number>>, mine: number | null): { mine: number | null; set?: number } {
  if (mine == null) return { mine }; const now = levels.train ?? 0; if (now !== mine) return { mine: null };
  if (want === mine) return { mine }; if (mine === 0 && Object.values(levels).some((v) => (v ?? 0) > 0)) return { mine: null };
  return { mine: want, set: want };
}
