// Falling asleep to the end of a record. The player knows a time and 「this song」; for a whole record we wait for its last song and say 「this song」 then.
import { createStore } from '../../lib/store.ts';
import { player, setSleep } from '../../player/index.ts';
import { lastOf, restOf, waned } from './next.ts';

/** The record that shall be the last one, by its album ('' is a queue of songs from everywhere); what was chosen, so that the slip can mark it; how long it was going to be, in seconds. */
export const bed = createStore<{ record: string | null; min: number; at: number | null; long: number }>({ record: null, min: 0, at: null, long: 0 });
const recordAt = () => { const { queue, index } = player.get(); return queue[index]?.albumId ?? ''; };
let watching = false;
function watch(): void {
  if (watching) return; watching = true;
  player.subscribe((s, p) => {
    const { record } = bed.get(); if (record == null) return;
    if (!s.queue.length || typeof s.sleep === 'number' || (s.sleep === null && p.sleep === 'track') || recordAt() !== record) { bed.set({ record: null }); return; } // something else was wished for, or it is over
    if ((s.index !== p.index || s.queue !== p.queue) && s.sleep !== 'track' && lastOf(s.queue, s.index) === s.index) setSleep('track');
  });
}
export type Bedtime = 'track' | 'record' | number | null;
export function sleepAfter(b: Bedtime): void {
  bed.set({ record: null, min: 0, at: null });
  if (b === 'record') { const s = player.get(); if (s.repeat === 'one' || lastOf(s.queue, s.index) === s.index) setSleep('track'); else { watch(); setSleep(null); bed.set({ record: recordAt() }); } }
  else { setSleep(b); if (typeof b === 'number') bed.set({ min: b, at: player.get().sleep as number }); }
  bed.set({ long: left() ?? 0 });
}
/** Seconds of music that are left, null when it goes on for ever. */
export const left = (): number | null => restOf(player.get(), bed.get().record != null, Date.now());
/** What is set, as one of the words on the slip. 0: some other time, chosen elsewhere. */
export const bedtime = (): Bedtime => { const { sleep } = player.get(), b = bed.get(); return b.record != null ? 'record' : typeof sleep === 'number' ? (sleep === b.at ? b.min : 0) : sleep; };
/** How much of that time has gone, 0…1. */
export function gone(): number { const l = left(); if (l == null) return 0; if (l > bed.get().long + 1) bed.set({ long: l }); return waned(l, bed.get().long); }
/** The same words wherever one asks. */
export function bedSays(): string {
  const b = bedtime(); if (b === null) return '听着睡'; if (b === 'track') return '听完这首就停'; if (b === 'record') return '听完这张就停'; return `还有 ${Math.max(1, Math.ceil((left() ?? 0) / 60))} 分钟`;
}
