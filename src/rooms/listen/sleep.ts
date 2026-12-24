// Falling asleep to the end of a record. The player knows a time and 「this song」; for a whole record we wait for its last song and say 「this song」 then.
import { useEffect, useState } from 'react';
import { createStore } from '../../lib/store.ts';
import { player, setSleep } from '../../player/index.ts';
import { endOf, lastOf, restOf, waned } from './next.ts';

/** The songs that were left of the record that shall be the last one; what was chosen, so that it can be marked; how long it was going to be, in seconds. */
export const bed = createStore<{ record: ReadonlySet<string> | null; min: number; at: number | null; long: number }>({ record: null, min: 0, at: null, long: 0 });
const end = (): number | null => { const { queue, index } = player.get(), { record } = bed.get(); return record && endOf(queue, index, record); };
let watching = false, own = false;
function watch(): void {
  if (watching) return; watching = true;
  player.subscribe((s, p) => {
    if (own || !bed.get().record) return;
    if (s.sleep !== p.sleep) { bed.set({ record: null }); return; } // something else was wished for, or it is over
    if (s.index === p.index && s.queue === p.queue) return;
    const z = end()!, to = z === s.index ? 'track' : null; if (z < 0) bed.set({ record: null }); // another record was put on
    if (s.sleep !== to) { own = true; setSleep(to); own = false; } // taken back as well: one may go back from the last song, or put another record on
  });
}
export type Bedtime = 'track' | 'record' | number | null;
export function sleepAfter(b: Bedtime): void {
  bed.set({ record: null, min: 0, at: null });
  if (b === 'record') { const s = player.get(), z = lastOf(s.queue, s.index); if (s.repeat === 'one' || z === s.index) setSleep('track'); else { watch(); setSleep(null); bed.set({ record: new Set(s.queue.slice(s.index, z + 1).map((t) => t.id)) }); } }
  else { setSleep(b); if (typeof b === 'number') bed.set({ min: b, at: player.get().sleep as number }); }
  bed.set({ long: left() ?? 0 });
}
/** Seconds of music that are left, null when it goes on for ever. */
export const left = (): number | null => restOf(player.get(), end(), Date.now());
/** What is set, as one of the choices. 0: some other time, chosen elsewhere. */
export const bedtime = (): Bedtime => { const { sleep } = player.get(), b = bed.get(); return b.record ? 'record' : typeof sleep === 'number' ? (sleep === b.at ? b.min : 0) : sleep; };
/** How much of that time has gone, 0…1. */
export function gone(): number { const l = left(); if (l == null) return 0; if (l > bed.get().long + 1) bed.set({ long: l }); return waned(l, bed.get().long); }
/** The minutes that are left, the one that has begun counted whole; null when nothing is set. The last seconds are still one minute: it is not over before it is quiet. */
export const minutesLeft = (): number | null => { const l = left(); return l == null ? null : Math.max(1, Math.ceil(l / 60 - .05)); };
/** The same, kept up to date. */
export function useMoon(): number | null {
  const [min, set] = useState(minutesLeft); useEffect(() => { const see = () => set(minutesLeft()); see(); const offs = [player.subscribe(see), bed.subscribe(see)], n = setInterval(see, 5000); return () => { offs.forEach((f) => f()); clearInterval(n); }; }, []); return min;
}
