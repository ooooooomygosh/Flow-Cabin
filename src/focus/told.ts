// What the slip still has to say when nothing runs any more: what was done, that it was too short to be written down, or that the break is over.
// It stands there until something new is begun or written.
import { createStore } from '../lib/store.ts';
import { on } from '../lib/bus.ts';
import { focus } from './clock.ts';
import { MIN, RECORDED_FROM } from './machine.ts';

export interface Told { what: 'done' | 'short' | 'rested' | null; /** Somebody has been there since. Until then it does not leave with the other controls. */ seen: boolean }
export const told = createStore<Told>({ what: null, seen: false });
on('focus:end', (e) => told.set({ what: e.seconds >= RECORDED_FROM ? 'done' : 'short', seen: false }));
/** Whoever ends the break has done enough: the slip says once more what was done, and asks nothing. A break that ran out last night is no news this morning. */
let before: Told['what'] = null;
on('break:end', (e) => told.set({ what: e.out ? (Date.now() - focus.get().endedAt < 10 * MIN ? 'rested' : null) : before, seen: false }));
on('break:start', () => { before = told.get().what === 'done' ? 'done' : null; told.set({ what: null }); }); on('focus:start', () => { before = null; told.set({ what: null }); });
focus.subscribe((s, p) => { if (s.note !== p.note && s.note && s.mode === 'idle' && p.mode === 'idle' && told.get().what) told.set({ what: null }); });
