// Small things of this room that nobody has to remember: which slip is open, and whether the fire was covered.
import { createStore } from '../../lib/store.ts';
import { ambience } from '../../ambience/index.ts';
import { heard, night, setLevel } from '../../outside/index.tsx';
import { covered } from './embers.ts';

export const room = createStore<{ open: 'window' | 'books' | null; /** Epoch ms when the fire was covered with ash, null while it burns. */ ash: number | null }>({ open: null, ash: null });
export const isCovered = (): boolean => covered(room.get().ash, Date.now());
/** Cover it: the flames go and so does their sound. Or rake the ash away, and they come back. */
export function cover(on: boolean): void { room.set({ ash: on ? Date.now() : null }); if (on && heard('fire') > 0) setLevel('fire', 0); }
/** How much of the fire is left: it sinks with everything else while somebody falls asleep. */
export function kept(now = Date.now()): number { if (isCovered()) return 0; const { from, until } = night.get(); return until && from ? Math.max(0, Math.min(1, (until - now) / Math.max(1, until - from))) : 1; }
// A fire one can hear is burning.
ambience.subscribe(() => { if (room.get().ash != null && heard('fire') > 0) room.set({ ash: null }); });
// The time to fall asleep has run out: embers. Taken back before that, everything returns in the same breath, and nothing is covered.
night.subscribe((s, p) => { if (p.until && !s.until) queueMicrotask(() => { if (Date.now() >= p.until! - 3000 && !night.get().until && !(heard('fire') > 0)) room.set({ ash: Date.now() }); }); });
export const flip = (what: 'window' | 'books'): void => room.set((s) => ({ open: s.open === what ? null : what }));
