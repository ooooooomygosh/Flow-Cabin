// Going to sleep: every sound sinks to nothing until a given time, and the fire with it. Pure.
import type { SoundId } from '../ambience/index.ts';

type Levels = Partial<Record<SoundId, number>>;
export interface Doze { from: number; until: number; /** Levels it sinks from. */ base: Levels; /** What was set last, to notice a hand in between. */ put: Levels }
export const LONG = 20;

export const begin = (levels: Levels, from: number, until: number): Doze => ({ from, until, base: { ...levels }, put: { ...levels } });
/** 1 at the start, 0 at the end. */
export const share = (d: Doze, now: number): number => (d.until <= d.from ? 0 : Math.max(0, Math.min(1, (d.until - now) / (d.until - d.from))));
export const minutesLeft = (until: number, now: number): number => Math.max(1, Math.ceil((until - now) / 60_000));

/** The levels for this moment. One that was moved by hand meanwhile sinks from where the hand left it. */
export function sink(d: Doze, levels: Levels, now: number): Doze {
  const k = share(d, now), base = { ...d.base }, put: Levels = {};
  for (const id of new Set([...Object.keys(d.base), ...Object.keys(levels)]) as Set<SoundId>) {
    const is = levels[id] ?? 0; if (Math.abs(is - (d.put[id] ?? 0)) > .02) base[id] = k > .05 ? Math.min(1, is / k) : 0;
    put[id] = Math.round((base[id] ?? 0) * k * 1000) / 1000;
  }
  return { ...d, base, put };
}
