// How much of the fire there is: it burns down over a stretch of work, and goes out when the house falls asleep.
import { createStore } from '../../lib/store.ts';
import { heard, night } from '../../outside/index.tsx';
import { share as asleep } from '../../outside/doze.ts';
import { ambience } from '../../ambience/index.ts';
import { share } from '../../focus/share.ts';
import { covered, left } from './embers.ts';

export const room = createStore<{ /** Epoch ms when it went out, null while it burns. */ ash: number | null }>({ ash: null });
export const isOut = (): boolean => covered(room.get().ash, Date.now());
/** It burns down with the work, and with everything else while somebody falls asleep. */
export function kept(now = Date.now()): number { if (isOut()) return 0; const { from, until } = night.get(); return left(share()) * (until && from ? asleep(from, until, now) : 1); }
// A fire one can hear is burning, and whoever sits down to work by it finds it lit.
ambience.subscribe(() => { if (room.get().ash != null && heard('fire') > 0) room.set({ ash: null }); });
export const lightIt = (): void => { if (room.get().ash != null) room.set({ ash: null }); };
// The time to fall asleep has run out: embers. Taken back before that, everything returns in the same breath.
night.subscribe((s, p) => { if (p.until && !s.until) queueMicrotask(() => { if (Date.now() >= p.until! - 3000 && !night.get().until && !(heard('fire') > 0)) room.set({ ash: Date.now() }); }); });
