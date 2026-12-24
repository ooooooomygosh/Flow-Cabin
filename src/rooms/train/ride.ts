// The ride while it happens: leaving, the sound of the wheels, the ticket at the end. The timer itself is the one everybody uses (src/focus);
// a journey is only another way to look at it.
import { createStore } from '../../lib/store.ts';
import { persist } from '../../lib/persist.ts';
import { on } from '../../lib/bus.ts';
import { ambience, setSound } from '../../ambience/index.ts';
import { focus, reading } from '../../focus/index.tsx';
import { startLineFor } from '../../plan/index.ts';
import { journey, whereAt, type Journey, type Where } from './journey.ts';
import { TRIPS, lineOf, lineOn } from './lines.ts';
import { keep, nextNo, reviveRide, reviveTickets, ticketFor, wheels, type Ride, type Ticket } from './tickets.ts';

/** Saved: the tickets and the ride that is on. */
export const book = createStore<{ tickets: Ticket[]; ride: Ride | null }>({ tickets: [], ride: null });
/** Only for the hand: the station chosen, the one under the pointer, the ticket just punched, the trunk. */
export const cab = createStore<{ to: number; over: number | null; fresh: Ticket | null; open: boolean; say: { what: 'crane' | 'book'; text: string } | null }>({ to: TRIPS[1][1], over: null, fresh: null, open: false, say: null });
/** Soft: the room is meant to be heard, not the train. */
const SOFT = .36;
/** This long in the carriage during a session begun elsewhere, and it is a journey too. */
const SETTLED = 45_000;

let begun = false, inside = 0, stayed = false;
/** Documents are there once the app has started, so everything that needs them asks here first. */
export function ready(): void {
  if (begun) return; begun = true; const pretend = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mock');
  if (pretend) void import('./mock.ts').then((m) => book.set({ tickets: m.pretendTickets() })); else persist(book, 'train', (s) => s, (d) => ({ tickets: reviveTickets(d.tickets), ride: reviveRide(d.ride) }));
}

/** The journey going on now, whoever started it. null when nobody is working. */
export function journeyNow(): Journey | null { const f = focus.get(); if (f.mode !== 'focus') return null; const r = book.get().ride; return journey(r ? lineOf(r.line) : lineOn(f.startedAt), f.length); }
export function placeNow(j = journeyNow()): Where | null { return j && whereAt(j, reading().elapsed, focus.get().stay); }
/** Really on the train, not only at work somewhere in the house. */
export const riding = (): boolean => { ready(); return !!book.get().ride && focus.get().mode === 'focus'; };

export function depart(): void {
  ready(); const line = lineOn(), to = cab.get().to; cab.set({ fresh: null, open: false, over: null, say: null });
  startLineFor(line.at[to]); book.set({ ride: { line: line.id, sound: 0 } }); turn();
}
/** Someone who came in during a session and stayed is travelling as well. The sound is left alone: nobody asked for a train. */
export function settle(): void { if (!inside) return; const f = focus.get(); if (f.mode === 'focus' && !book.get().ride && Date.now() - inside > SETTLED) book.set({ ride: { line: lineOn(f.startedAt).id, sound: null } }); }
export function enter(): () => void { inside = Date.now(); return () => { inside = 0; cab.set({ open: false, over: null, say: null }); }; }

/** The wheels are heard while the train moves. */
function turn(): void {
  const { ride } = book.get(); if (!ride) return; const f = focus.get(), rolls = f.mode === 'focus' && f.pausedAt == null && (f.rangAt == null || f.stay), w = wheels(rolls ? SOFT : 0, ambience.get().levels, ride.sound);
  if (w.set != null) setSound('train', w.set); if (w.mine !== ride.sound) book.set({ ride: { ...ride, sound: w.mine } });
}
focus.subscribe((s, p) => { if (p.mode === 'focus') stayed = p.stay; if (s.mode === 'focus' && (s.pausedAt !== p.pausedAt || s.rangAt !== p.rangAt || s.stay !== p.stay)) { ready(); turn(); } });
on('focus:start', () => { ready(); if (book.get().ride) book.set({ ride: null }); cab.set({ fresh: null }); });
on('focus:end', (e) => {
  ready(); const { ride, tickets } = book.get(); if (!ride && !inside) return;
  const t = ticketFor(journey(ride ? lineOf(ride.line) : lineOn(e.startedAt), e.planned), { startedAt: e.startedAt, seconds: e.seconds, endedAt: focus.get().endedAt || Date.now(), note: e.note, no: nextNo(tickets), on: stayed });
  if (ride?.sound) setSound('train', wheels(0, ambience.get().levels, ride.sound).set ?? ambience.get().levels.train ?? 0);
  book.set({ ride: null, ...(t && { tickets: keep(tickets, t) }) }); if (t) cab.set({ fresh: t });
});
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { train: { book, cab, depart } });
