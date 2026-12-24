// What follows by itself, and where a record ends in the queue. Pure.
import type { PlayerState } from '../../player/index.ts';
import type { Track } from '../../shared/types.ts';

/** How long before the end the next song is named. Seconds. */
export const SOON = 20;
/** The song that will follow, or null when nothing does or nobody can know. */
export function following(s: Pick<PlayerState, 'queue' | 'index' | 'repeat' | 'shuffle' | 'sleep'>): Track | null {
  if (s.repeat === 'one' || s.sleep === 'track') return null; const { queue: q, index: i } = s;
  for (let j = i + 1; j < q.length; j++) if (q[j].playable !== false) return q[j];
  if (s.repeat === 'off' || s.shuffle) return null; // a new shuffled round is drawn when it begins
  const first = q.find((t) => t.playable !== false); return first && first !== q[i] ? first : null;
}
/** In the last seconds of a song: what comes next. */
export function comingUp(s: Pick<PlayerState, 'queue' | 'index' | 'repeat' | 'shuffle' | 'sleep' | 'playing' | 'time' | 'duration'>, now = Date.now()): Track | null {
  const left = s.duration - s.time; if (!s.playing || !(s.duration > SOON * 1.5) || left > SOON || left < 0) return null;
  return typeof s.sleep === 'number' && s.sleep < now + left * 1000 ? null : following(s);
}
/** Index of the last song of the record that is on, as far as the queue goes. Songs from everywhere count as one record. */
export function lastOf(queue: readonly Track[], index: number): number {
  const id = queue[index]?.albumId; let last = index; if (!queue[index]) return -1;
  if (!id) return queue.length - 1; for (let j = index + 1; j < queue.length; j++) if (queue[j].albumId === id) last = j; else if (j === index + 1) return index; else break;
  return last;
}
/** Where the last of these songs waits, from the one that is on: what was put in between is heard on the way. -1 when none is left. */
export const endOf = (queue: readonly Track[], index: number, songs: ReadonlySet<string>): number => queue.findLastIndex((t, i) => i >= index && songs.has(t.id));
/** Seconds of music left before it stops by itself: to a moment, to the end of this song, or of the one at `end`. null when nothing stops it. */
export function restOf(s: Pick<PlayerState, 'queue' | 'index' | 'sleep' | 'time' | 'duration'>, end: number | null, now: number): number | null {
  if (typeof s.sleep === 'number') return Math.max(0, (s.sleep - now) / 1000); if (end == null && s.sleep !== 'track') return null;
  let n = Math.max(0, (s.duration || s.queue[s.index]?.duration || 0) - s.time); for (let j = s.index + 1; j <= (end ?? s.index); j++) n += s.queue[j].duration ?? 240; return n;
}
/** The share of the time that has gone. */
export const waned = (left: number, long: number): number => (long > 0 ? Math.max(0, Math.min(1, 1 - left / long)) : 0);
