// What the row over the song still has to say when nothing runs any more: what was done, that it was too short to be written down, or that the break is over.
// It stands there until something new is begun or written.
import { createStore } from '../lib/store.ts';
import { on } from '../lib/bus.ts';
import { focus } from './clock.ts';
import { MIN, RECORDED_FROM, waits } from './machine.ts';

export interface Told { what: 'done' | 'short' | 'rested' | null; /** Somebody has been there since. Until then it does not leave with the other controls. */ seen: boolean }
export const told = createStore<Told>({ what: null, seen: false });
on('focus:end', (e) => told.set({ what: e.seconds >= RECORDED_FROM ? 'done' : 'short', seen: false }));
/** Whoever ends the break has done enough: it says once more what was done, and asks nothing. A break that ran out last night is no news this morning. */
let before: Told['what'] = null;
on('break:end', (e) => told.set({ what: e.out ? (Date.now() - focus.get().endedAt < 10 * MIN ? 'rested' : null) : before, seen: false }));
on('break:start', () => { before = told.get().what === 'done' ? 'done' : null; told.set({ what: null }); }); on('focus:start', () => { before = null; told.set({ what: null }); });
focus.subscribe((s, p) => { if (s.note !== p.note && s.note && s.mode === 'idle' && p.mode === 'idle' && told.get().what) told.set({ what: null }); });
/** Somebody who comes back should find it there: it waits for an answer, stands still, or has something new to say. Then the glass it stands on does not leave with the other controls, and neither does it while nothing has ever been begun. */
export function useStays(): boolean {
  const news = told.use((t) => t.what != null && !t.seen); return focus.use((f) => (f.mode === 'idle' ? !f.endedAt || news : f.pausedAt != null || waits(f)));
}
