// Things that happened. Modules listen here instead of importing each other.
import type { Album, Track } from '../shared/types.ts';

export interface Events {
  /** A track started sounding. */
  'track:start': { track: Track };
  /** A track stopped for any reason. `seconds` is the time actually heard. */
  'track:end': { track: Track; startedAt: number; seconds: number; finished: boolean };
  /** An album was put on: the scene plays the record change. */
  'record:change': { album: Album | null; track: Track; cover?: string };
  'focus:start': { minutes: number | null; note: string };
  'focus:end': { startedAt: number; seconds: number; /** Seconds, like `seconds`. */ planned: number | null; note: string; finished: boolean; /** Stretches between pauses, [epoch ms, seconds]. */ parts?: [number, number][] };
  'break:start': { minutes: number };
  /** `out`: it ran out by itself. Otherwise somebody ended it. */
  'break:end': { out: boolean };
  /** The room has come out of the dark after the start. */
  'room:lit': Record<string, never>;
  /** One short line at the bottom of the window. */
  'toast': { text: string; action?: { label: string; run: () => void } };
}
type Fn<K extends keyof Events> = (e: Events[K]) => void;
const map = new Map<keyof Events, Set<Fn<never>>>();
export function on<K extends keyof Events>(k: K, fn: Fn<K>): () => void {
  let s = map.get(k); if (!s) map.set(k, (s = new Set()));
  s.add(fn as Fn<never>); return () => { s.delete(fn as Fn<never>); };
}
export function emit<K extends keyof Events>(k: K, e: Events[K]): void { for (const fn of [...(map.get(k) ?? [])]) (fn as Fn<K>)(e); }
export const toast = (text: string, action?: Events['toast']['action']) => emit('toast', { text, action });
